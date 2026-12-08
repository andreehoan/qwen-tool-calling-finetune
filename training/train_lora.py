#!/usr/bin/env python3
"""
LoRA fine-tune of Qwen3.6-35B-A3B (mixture-of-experts, about 3B active
parameters per token) for tool calling, using Unsloth + TRL.

These are the settings used for the v0.4 run (1,321 examples, 3 epochs,
498 optimizer steps, roughly 35-40 minutes on one rented H200 GPU).

Input: a JSONL file, one conversation per line:
    {"messages": [{"role": "user", "content": "..."},
                  {"role": "assistant", "content": "<tool_call>\\n{...}\\n</tool_call>"},
                  {"role": "user", "content": "<tool_response>\\n...\\n</tool_response>"},
                  {"role": "assistant", "content": "final answer"}]}

Usage:
    python training/train_lora.py --data train.jsonl --out output/adapter
"""

import os

# Unsloth reads these at import time.
os.environ.setdefault("UNSLOTH_MOE_BACKEND", "grouped_mm")  # much faster than native_torch for MoE
os.environ.setdefault("UNSLOTH_RETURN_LOGITS", "1")

import argparse
import json

import torch
from datasets import Dataset
from trl import SFTConfig, SFTTrainer
from unsloth import FastLanguageModel

BASE_MODEL = "unsloth/Qwen3.6-35B-A3B"
MAX_SEQ_LEN = 2048

# --- hyperparameters (v0.4) -------------------------------------------------
LORA_R = 16            # raised from 8 in v0.3 (at r=8 the written answers looked under-trained)
LORA_ALPHA = 32        # 2 x r
TARGET_MODULES = [     # attention + fused MoE expert projections
    "q_proj", "k_proj", "v_proj", "o_proj",
    "gate_up_proj", "down_proj",
]
LEARNING_RATE = 2e-4
EPOCHS = 3
BATCH_SIZE = 1
GRAD_ACCUM = 8         # effective batch 8
WARMUP_RATIO = 0.05
WEIGHT_DECAY = 0.01
NEFTUNE_ALPHA = 5      # embedding noise during training
SEED = 42


def load_records(path: str) -> list[dict]:
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    # 4-bit base weights for training (QLoRA), bf16 compute.
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=BASE_MODEL,
        max_seq_length=MAX_SEQ_LEN,
        load_in_4bit=True,
        dtype=torch.bfloat16,
    )
    model = FastLanguageModel.get_peft_model(
        model,
        r=LORA_R,
        lora_alpha=LORA_ALPHA,
        target_modules=TARGET_MODULES,
        lora_dropout=0.0,
        bias="none",
        use_gradient_checkpointing="unsloth",
        random_state=SEED,
        use_rslora=False,
        loftq_config=None,
    )

    # The model loads with a multimodal processor; use its inner text tokenizer
    # so the chat template is applied to text only.
    text_tok = tokenizer.tokenizer if hasattr(tokenizer, "tokenizer") else tokenizer

    def tokenize_record(example: dict) -> dict:
        text = text_tok.apply_chat_template(
            example["messages"], tokenize=False, add_generation_prompt=False,
            chat_template_kwargs={"enable_thinking": False},
        )
        enc = text_tok(text, max_length=MAX_SEQ_LEN, truncation=True, padding=False)
        # NOTE: labels cover the whole conversation (user turns included). This is
        # what the v0.4 run did. Masking the loss to assistant turns only is the
        # usual choice and is worth testing; it was not tried in this project.
        enc["labels"] = list(enc["input_ids"])
        return enc

    # Pre-tokenize so the trainer gets input_ids/attention_mask/labels directly.
    # Passing raw "messages" or "text" columns ran into column-handling errors
    # in the TRL/Unsloth versions used here.
    raw = Dataset.from_list(load_records(args.data))
    ds = raw.map(tokenize_record, remove_columns=raw.column_names)

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=ds,
        args=SFTConfig(
            per_device_train_batch_size=BATCH_SIZE,
            gradient_accumulation_steps=GRAD_ACCUM,
            warmup_ratio=WARMUP_RATIO,
            num_train_epochs=EPOCHS,
            learning_rate=LEARNING_RATE,
            bf16=True,
            fp16=False,
            logging_steps=10,
            optim="adamw_8bit",
            weight_decay=WEIGHT_DECAY,
            lr_scheduler_type="cosine",
            seed=SEED,
            output_dir=os.path.join(args.out, "checkpoints"),
            save_strategy="no",
            report_to="none",
            neftune_noise_alpha=NEFTUNE_ALPHA,
            max_seq_length=MAX_SEQ_LEN,
            packing=False,
            remove_unused_columns=False,
        ),
    )

    print(f"[train] {len(ds)} records, {EPOCHS} epochs", flush=True)
    stats = trainer.train()
    print(f"[train] final loss: {stats.training_loss:.4f}", flush=True)

    # Keep the raw adapter. An earlier version kept only the exported model,
    # which meant any re-export required retraining.
    os.makedirs(args.out, exist_ok=True)
    model.save_pretrained(args.out)
    tokenizer.save_pretrained(args.out)
    print(f"[train] adapter saved to {args.out}", flush=True)


if __name__ == "__main__":
    main()
