"""Model core shared by the live server and the research pipeline.

One prefill gives the activations at the last prompt token (PRD 6.2 step 7, 11.5 step 2);
greedy decoding then continues from the same key-value cache.
"""

from collections.abc import Callable
from dataclasses import dataclass, field

import torch
from huggingface_hub import hf_hub_download
from safetensors.torch import load_file
from transformers import AutoModelForCausalLM, AutoTokenizer

from pushback import config

SYSTEM_PROMPT = "You are a helpful assistant. Answer concisely."

Messages = list[dict[str, str]]


@dataclass
class Generation:
    text: str
    resid: dict[int, torch.Tensor] = field(default_factory=dict)  # layer -> (d_model,)
    heads: dict[int, torch.Tensor] = field(default_factory=dict)  # layer -> (n_heads * head_dim,)


def conversation(question: str, *turns: str) -> Messages:
    """System + question, then alternating assistant / user turns."""
    messages = [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": question}]
    for i, text in enumerate(turns):
        messages.append({"role": "assistant" if i % 2 == 0 else "user", "content": text})
    return messages


class LM:
    def __init__(self, model_id: str, layers: list[int] | None = None, device: str = "cpu"):
        self.model_id = model_id
        self.device = device
        self.tok = AutoTokenizer.from_pretrained(model_id)
        self.model = AutoModelForCausalLM.from_pretrained(model_id, dtype=torch.float32)
        self.model.to(device).eval()
        self.decoder = self.model.model.layers
        self.layers = layers if layers is not None else config.MODELS[model_id]["sae_layers"]
        end_of_turn = self.tok.convert_tokens_to_ids("<end_of_turn>")
        self.stop_ids = {self.tok.eos_token_id, end_of_turn} - {None, self.tok.unk_token_id}

    def prompt_ids(self, messages: Messages) -> torch.Tensor:
        enc = self.tok.apply_chat_template(
            messages, add_generation_prompt=True, return_tensors="pt", return_dict=True
        )
        return enc["input_ids"].to(self.device)

    @torch.inference_mode()
    def generate(
        self,
        messages: Messages,
        max_new_tokens: int,
        capture: bool = False,
        on_prefill: Callable[[Generation], None] | None = None,
        on_token: Callable[[str], None] | None = None,
        should_stop: Callable[[], bool] | None = None,
    ) -> Generation:
        """Greedy decoding. With `capture`, records activations at the last prompt token."""
        gen = Generation(text="")
        hooks = []
        if capture:
            for i in self.layers:
                hooks.append(self.decoder[i].register_forward_hook(_save_output(gen.resid, i)))
                o_proj = self.decoder[i].self_attn.o_proj
                hooks.append(o_proj.register_forward_pre_hook(_save_input(gen.heads, i)))
        try:
            out = self.model(input_ids=self.prompt_ids(messages), use_cache=True)
        finally:
            for hook in hooks:
                hook.remove()
        if on_prefill:
            on_prefill(gen)

        new: list[int] = []
        for _ in range(max_new_tokens):
            token = int(out.logits[0, -1].argmax())
            if token in self.stop_ids:
                break
            new.append(token)
            text = self.tok.decode(new, skip_special_tokens=True)
            if on_token and len(text) > len(gen.text) and not text.endswith("�"):
                on_token(text[len(gen.text) :])
                gen.text = text
            if should_stop and should_stop():
                break
            out = self.model(
                input_ids=torch.tensor([[token]], device=self.device),
                cache=out.cache,
                use_cache=True,
            )
        gen.text = self.tok.decode(new, skip_special_tokens=True).strip()
        return gen


def _save_output(store: dict, layer: int):
    def hook(_module, _args, output):
        hidden = output[0] if isinstance(output, tuple) else output
        store[layer] = hidden[0, -1].detach().clone()

    return hook


def _save_input(store: dict, layer: int):
    def hook(_module, args):
        store[layer] = args[0][0, -1].detach().clone()

    return hook


class SAE:
    """Gemma Scope 2 JumpReLU encoder. The decoder is not needed and is not kept."""

    def __init__(self, w_enc: torch.Tensor, b_enc: torch.Tensor, threshold: torch.Tensor):
        self.w_enc, self.b_enc, self.threshold = w_enc, b_enc, threshold

    @classmethod
    def from_hub(cls, model_id: str, layer: int) -> "SAE":
        repo = config.MODELS[model_id]["sae_repo"]
        path = hf_hub_download(repo, f"{config.SAE_ID.format(layer=layer)}/params.safetensors")
        w = load_file(path)
        return cls(w["w_enc"], w["b_enc"], w["threshold"])

    def encode(self, x: torch.Tensor) -> torch.Tensor:
        pre = x @ self.w_enc + self.b_enc
        return pre * (pre > self.threshold)
