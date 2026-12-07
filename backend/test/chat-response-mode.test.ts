import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyChatResponse, deterministicChatReply, fastChatSystemInstructions } from "../src/services/chatResponseMode.js";

test("Fast classification covers greetings, definitions, common knowledge and deterministic calculations", () => {
  for (const question of ["Xin chào", "Protein là gì?", "Vì sao cần uống đủ nước?",
    "Tính BMI cho 65 kg và cao 1,70 m", "20% của 450 là bao nhiêu?"]) {
    assert.equal(classifyChatResponse(question), "fast", question);
  }
  assert.match(deterministicChatReply("Tính BMI cho 65 kg và cao 1,70 m") ?? "", /22,49/);
  assert.match(deterministicChatReply("20% của 450 là bao nhiêu?") ?? "", /90/);
  assert.equal(deterministicChatReply("Tính BMI cho tôi"), null);
  assert.match(fastChatSystemInstructions, /Không chẩn đoán/);
  assert.match(fastChatSystemInstructions, /Không bịa dữ liệu cá nhân/);
});

test("Standard classification preserves health context, complex analysis and follow-up context", () => {
  for (const question of ["Hôm nay tôi đã ăn bao nhiêu calo?", "Đêm qua tôi ngủ bao lâu?",
    "Phân tích vận động hôm nay", "Tổng hợp sức khỏe 7 ngày gần đây",
    "Vậy còn chi tiết hơn thì sao?"]) {
    assert.equal(classifyChatResponse(question, ["Hôm nay tôi đã đi bao nhiêu bước?"]), "standard", question);
  }
});
