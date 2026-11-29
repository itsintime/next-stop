#!/usr/bin/env python3
import json
import os
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
os.environ.setdefault("HF_HOME", str(ROOT / ".ltp-models" / "huggingface"))
os.environ.setdefault("HF_HUB_OFFLINE", "0")

from ltp import LTP
import ltp as ltp_package
import torch
import transformers
import huggingface_hub
from huggingface_hub import model_info


def token_positions(text, tokens):
    positions = []
    cursor = 0
    fallback = 0
    for token in tokens:
        token = token.strip()
        if not token:
            positions.append((fallback, fallback))
            continue
        found = text.find(token, cursor)
        if found < 0:
            found = text.find(token)
        if found < 0:
            found = fallback
        end = found + len(token)
        positions.append((found, end))
        cursor = end
        fallback = end
    return positions


def span_text(text, positions, start, end):
    if start is None or end is None or start < 0 or end < start or end >= len(positions):
        return ""
    char_start = positions[start][0]
    char_end = positions[end][1]
    return text[char_start:char_end]


def actor_label(value):
    if not value:
        return "unknown"
    if "本人" in value or "自己" in value or (("我" in value) and not value.startswith("由")):
        return "self"
    if value.startswith("由"):
        return "self" if ("我" in value or "本人" in value or "自己" in value) else "other"
    return "unknown"


def argument_actor(role, value, start, end, tokens, pos, ner):
    if role != "A0":
        return "unknown"
    direct = actor_label(value)
    if direct != "unknown":
        return direct
    for label, text, ner_start, ner_end in ner:
        if label in {"Nh", "Ni"} and start <= ner_end and end >= ner_start:
            return "other"
    if any(pos[index] in {"nh", "ni", "nt"} for index in range(start, min(end + 1, len(pos)))):
        return "other"
    if any(word in value for word in ("团队", "小组", "公司", "部门", "实验室", "厂商", "外包", "运营", "研发")):
        return "other"
    return "unknown"


def is_actor_argument(role, value):
    return role == "A0"


def srl_actions(text, tokens, pos, positions, srl, dep, ner):
    actions = []
    covered = set()
    heads = dep["head"]
    labels = dep["label"]
    for item in srl:
        predicate_index = item["index"]
        predicate = item["predicate"]
        start = predicate_index
        end = predicate_index
        if predicate == "排" and predicate_index > 0 and tokens[predicate_index - 1] == "重":
            start = predicate_index - 1
        if predicate_index >= len(pos) or pos[predicate_index] != "v":
            cursor = predicate_index
            while cursor > 0 and heads[cursor] > 0:
                parent = heads[cursor] - 1
                if parent < cursor and pos[parent] == "v":
                    start = parent
                    cursor = parent
                else:
                    break
            end = start
            while end + 1 < predicate_index and pos[end + 1] == "v" and len(tokens[end + 1]) == 1 and end - start < 1:
                end += 1
        action_text = span_text(text, positions, start, end)
        arguments = []
        actor = "unknown"
        for role, value, arg_start, arg_end in item.get("arguments", []):
            surface = span_text(text, positions, arg_start, arg_end)
            arguments.append({"role": role, "text": surface, "start": positions[arg_start][0], "end": positions[arg_end][1]})
            if is_actor_argument(role, surface):
                actor = argument_actor(role, surface, arg_start, arg_end, tokens, pos, ner)
        if actor == "unknown":
            for child, head in enumerate(heads):
                if head == predicate_index + 1 and labels[child] == "SBV":
                    surface = span_text(text, positions, child, child)
                    if {"我", "本人", "自己"} & set(surface):
                        actor = actor_label(surface)
                        arguments.append({"role": "A0", "text": surface, "start": positions[child][0], "end": positions[child][1]})
                    break
        if not any(arg["role"].startswith("A1") for arg in arguments):
            phrase_end = end
            for cursor in range(end + 1, len(tokens)):
                if tokens[cursor] in {"，", ",", "。", "；", ";", "并", "并且", "同时", "但", "但是", "不过", "然而"}:
                    break
                phrase_end = cursor
            if phrase_end > end:
                arguments.append({"role": "A1", "text": span_text(text, positions, end + 1, phrase_end), "start": positions[end + 1][0], "end": positions[phrase_end][1]})
        actions.append({
            "source": "srl",
            "predicate": predicate,
            "action": action_text,
            "tokenStart": start,
            "tokenEnd": end,
            "start": positions[start][0],
            "end": positions[end][1],
            "actor": actor,
            "arguments": arguments,
        })
        covered.update(range(start, end + 1))
    for action in actions:
        for other in actions:
            if other is action:
                continue
            if re.search(r"交给|交由|转交|委派|留给", other["action"]):
                if any(arg["role"] == "A1" and action["start"] >= arg["start"] and action["end"] <= arg["end"] for arg in other["arguments"]):
                    action["actor"] = "other"
                    action["embeddedInHandoff"] = True
            if any(arg["role"] == "ARGM-TMP" and action["start"] >= arg["start"] and action["end"] <= arg["end"] for arg in other["arguments"]):
                if action["actor"] == "unknown" and other["actor"] != "unknown":
                    action["actor"] = other["actor"]
                    action["actorFromTemporalHost"] = True
    return actions, covered


def subtree_tokens(index, heads, labels, wanted):
    output = []
    for child, head in enumerate(heads):
        if head == index + 1 and labels[child] in wanted:
            output.append(child)
    return output


def dep_actions(text, tokens, pos, positions, dep, srl_actions_list, covered, ner):
    actions = []
    heads = dep["head"]
    labels = dep["label"]
    srl_by_index = {action["tokenStart"]: action for action in srl_actions_list}
    for index, token in enumerate(tokens):
        if pos[index] != "v" or index in covered or token in {"周报", "日报", "月报", "支付", "转化", "留存", "异常", "问题", "故障", "结果", "数据", "任务", "工作", "方案", "报告"}:
            continue
        if index + 1 < len(tokens) and tokens[index + 1] in {"会", "会议"}:
            continue
        actor = "unknown"
        arguments = []
        for child in subtree_tokens(index, heads, labels, {"SBV"}):
            surface = span_text(text, positions, child, child)
            arguments.append({"role": "A0", "text": surface, "start": positions[child][0], "end": positions[child][1]})
            actor = argument_actor("A0", surface, child, child, tokens, pos, ner)
        for child in subtree_tokens(index, heads, labels, {"VOB", "POB", "IOB", "COO"}):
            surface = span_text(text, positions, child, child)
            arguments.append({"role": "A1", "text": surface, "start": positions[child][0], "end": positions[child][1]})
        for child in subtree_tokens(index, heads, labels, {"ADV", "LOC", "TMP"}):
            surface = span_text(text, positions, child, child)
            arguments.append({"role": "ARGM", "text": surface, "start": positions[child][0], "end": positions[child][1]})
        if actor == "unknown" and heads[index] > 0:
            parent = heads[index] - 1
            if parent in srl_by_index:
                parent_action = srl_by_index[parent]
                actor = parent_action["actor"]
                for argument in parent_action["arguments"]:
                    if argument["role"].startswith("A"):
                        arguments.append(argument)
        actions.append({
            "source": "dep",
            "predicate": token,
            "action": token,
            "tokenStart": index,
            "tokenEnd": index,
            "start": positions[index][0],
            "end": positions[index][1],
            "actor": actor,
            "arguments": arguments,
        })
    return actions


def enrich_actions(text, tokens, pos, positions, dep, actions):
    actions.sort(key=lambda action: action["start"])
    stop = {"，", ",", "。", "；", ";", "并", "并且", "同时", "但", "但是", "不过", "然而"}
    for action in actions:
        for argument in action["arguments"]:
            if not argument["role"].startswith("A1"):
                continue
            start = next((index for index, position in enumerate(positions) if position[0] == argument["start"]), None)
            end = next((index for index, position in enumerate(positions) if position[1] == argument["end"]), None)
            if start is None or end is None:
                continue
            while end + 1 < len(tokens) and tokens[end + 1] not in stop:
                end += 1
            argument["text"] = span_text(text, positions, start, end)
            argument["end"] = positions[end][1]
    for action in actions:
        if action["source"] != "dep" or any(argument["role"].startswith("A") for argument in action["arguments"]):
            continue
        head = dep["head"][action["tokenStart"]] - 1
        if head >= 0 and pos[head] == "n":
            action["arguments"].append({"role": "A1", "text": span_text(text, positions, head, head), "start": positions[head][0], "end": positions[head][1]})
        for other in actions:
            if other["source"] != "srl" or other["start"] < action["end"]:
                continue
            between = text[action["end"]:other["start"]]
            if any(mark in between for mark in stop):
                break
            for argument in other["arguments"]:
                if argument["role"].startswith("A"):
                    action["arguments"].append(argument)
            break
    for action in actions:
        if action.get("embeddedInHandoff") or action["actor"] != "unknown":
            continue
        for other in actions:
            if other is action or other["actor"] == "unknown":
                continue
            if any(argument["role"] == "A1" and action["start"] >= argument["start"] and action["end"] <= argument["end"] for argument in other["arguments"]):
                action["actor"] = other["actor"]
                action["actorFromHost"] = True
                break
    for index, action in enumerate(actions):
        if index == 0 or any(argument["role"].startswith("A2") for argument in action["arguments"]):
            continue
        previous = actions[index - 1]
        if previous["action"] in {"使用", "采用", "利用"} and previous["end"] <= action["start"]:
            between = text[previous["end"]:action["start"]]
            if not any(mark in between for mark in stop):
                for argument in previous["arguments"]:
                    if argument["role"].startswith("A"):
                        action["arguments"].append({**argument, "role": "A2"})
    return actions


def parse_one(ltp, text):
    output = ltp.pipeline([text], tasks=["cws", "pos", "ner", "srl", "dep"])
    tokens = output.cws[0]
    pos = output.pos[0]
    srl = output.srl[0]
    dep = output.dep[0]
    positions = token_positions(text, tokens)
    srl_items, covered = srl_actions(text, tokens, pos, positions, srl, dep, output.ner[0])
    dep_items = dep_actions(text, tokens, pos, positions, dep, srl_items, covered, output.ner[0])
    actions = enrich_actions(text, tokens, pos, positions, dep, srl_items + dep_items)
    return {
        "text": text,
        "tokens": [{"text": token, "pos": pos[index], "start": positions[index][0], "end": positions[index][1]} for index, token in enumerate(tokens)],
        "raw": {"cws": tokens, "pos": pos, "ner": output.ner[0], "srl": srl, "dep": dep},
        "actions": actions,
    }


def main():
    payload = json.load(sys.stdin)
    texts = payload["texts"]
    started = time.perf_counter()
    ltp = LTP(payload.get("model", "LTP/small"))
    load_ms = (time.perf_counter() - started) * 1000
    parse_started = time.perf_counter()
    results = [parse_one(ltp, text) for text in texts]
    parse_ms = (time.perf_counter() - parse_started) * 1000
    model_id = payload.get("model", "LTP/small")
    if os.environ.get("HF_HUB_OFFLINE") == "1":
        ref = Path(os.environ["HF_HOME"]) / "hub" / f"models--{model_id.replace('/', '--')}" / "refs" / "main"
        revision = ref.read_text().strip()
    else:
        revision = model_info(model_id).sha
    json.dump({
        "model": {
            "id": model_id,
            "revision": revision,
            "ltp": ltp_package.__version__,
            "torch": torch.__version__,
            "transformers": transformers.__version__,
            "huggingfaceHub": huggingface_hub.__version__,
        },
        "loadMs": load_ms,
        "parseMs": parse_ms,
        "results": results,
    }, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
