#!/usr/bin/env python3
"""
Merge a trained LoRA adapter into the base model (bf16) and, optionally,
convert the result to GGUF with llama.cpp for local inference.

Why this script matters: on this mixture-of-experts model, a hand-written
merge (base + B @ A * scale, matching tensors by name) silently skipped the
LoRA weights on the expert layers. Only the attention and shared-expert
weights were applied, and the exam score fell from 84.4% to 69.9%. The model
still loaded and answered, so the problem only showed up in the exam diff.
Loading the adapter through Unsloth and calling save_pretrained_merged
applied all of them.

Usage:
    python training/merge_and_export.py --adapter output/adapter --out output/merged
    python training/merge_and_export.py --adapter output/adapter --out output/merged \
        --llama-cpp /path/to/llama.cpp --gguf output/model-bf16.gguf

Quantize afterwards with llama.cpp's llama-quantize (the shipped model used
IQ4_XS with an importance matrix).
"""

import os

os.environ.setdefault("UNSLOTH_MOE_BACKEND", "grouped_mm")

import argparse
import subprocess
import sys
from pathlib import Path

import torch
from unsloth import FastLanguageModel


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--adapter", required=True, help="Directory written by train_lora.py")
    ap.add_argument("--out", required=True, help="Directory for merged bf16 safetensors")
    ap.add_argument("--llama-cpp", help="Path to a llama.cpp checkout (for GGUF conversion)")
    ap.add_argument("--gguf", help="Output path for the bf16 GGUF")
    args = ap.parse_args()

    # Passing the adapter directory as model_name makes Unsloth load the base
    # model named in adapter_config.json and attach the adapter, including the
    # expert-layer LoRA weights.
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=args.adapter,
        max_seq_length=2048,
        load_in_4bit=False,
        dtype=torch.bfloat16,
    )
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    model.save_pretrained_merged(str(out), tokenizer, save_method="merged_16bit")
    print(f"[merge] merged bf16 weights -> {out}", flush=True)

    if args.llama_cpp and args.gguf:
        cmd = [sys.executable, str(Path(args.llama_cpp) / "convert_hf_to_gguf.py"),
               str(out), "--outfile", args.gguf, "--outtype", "bf16"]
        print("[convert] " + " ".join(cmd), flush=True)
        subprocess.run(cmd, check=True)
        print(f"[convert] wrote {args.gguf}", flush=True)
        print("[check] compare the tensor count of this GGUF against a GGUF of the "
              "unmodified base model before quantizing; a mismatch means layers were lost.")


if __name__ == "__main__":
    main()
