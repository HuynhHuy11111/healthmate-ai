const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const load = (file) => {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('exports', outputText)(exports);
  return exports;
};
const markdown = load('src/utils/chatMarkdown.ts');
const text = (tokens) => tokens.map((token) => token.text).join('');

test('HealthAI branding replaces model names and provides one conditional loading bubble', () => {
  const files = [
    'src/app/(tabs)/chat.tsx',
    'src/components/chat/ChatConsentCards.tsx',
    'src/hooks/useChatSession.ts',
  ].map((file) => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
  assert.doesNotMatch(files, /Qwen 3\.5 2B/);
  assert.match(files, /HealthAI đang trả lời/);
  assert.match(files, /Có dữ liệu sức khỏe/);
  assert.match(files, /Chỉ kiến thức chung/);
  assert.equal((files.match(/\{chat\.sending \? \(/g) ?? []).length, 1);
});

test('Markdown parser renders headings, paragraphs, line breaks, bold, inline code and long text', () => {
  const long = 'Nội dung dài '.repeat(100);
  const blocks = markdown.parseChatMarkdown(`# Kết quả\n\nĐoạn một\ndòng hai với **đậm** và \`mã\`.\n\n${long}`);
  assert.deepEqual(blocks.map((block) => block.type), ['heading', 'paragraph', 'paragraph']);
  assert.equal(blocks[0].level, 1);
  assert.equal(blocks[1].lines.length, 2);
  assert.ok(blocks[1].lines[1].some((token) => token.type === 'bold' && token.text === 'đậm'));
  assert.ok(blocks[1].lines[1].some((token) => token.type === 'code' && token.text === 'mã'));
  assert.equal(text(blocks[2].lines[0]), long);
});

test('Markdown parser renders ordered, unordered, blockquote and table blocks', () => {
  const blocks = markdown.parseChatMarkdown(
    `1. Một\n2. Hai\n\n- Calories\n* Protein\n\n> Lưu ý an toàn\n\n| Chỉ số | Giá trị |\n| --- | --- |\n| BMI | 22.49 |`,
  );
  assert.deepEqual(blocks.map((block) => block.type),
    ['ordered-list', 'unordered-list', 'blockquote', 'table']);
  assert.equal(blocks[0].lines.length, 2);
  assert.equal(blocks[1].lines.length, 2);
  assert.equal(text(blocks[2].lines[0]), 'Lưu ý an toàn');
  assert.match(text(blocks[3].lines[1]), /BMI.*22,49/);
});

test('Math normalization makes BMI and common LaTeX symbols readable without touching Vietnamese text', () => {
  assert.equal(markdown.normalizeChatMath('$BMI = 65 \\div 2.89 \\approx 22.49$'),
    'BMI = 65 ÷ 2,89 ≈ 22,49');
  assert.equal(markdown.normalizeChatMath('$BMI = \\frac{65}{1.70^2} \\approx 22.49$'),
    'BMI = (65) ÷ (1,70^2) ≈ 22,49');
  assert.equal(markdown.normalizeChatMath('Tỷ lệ 20\\% \\times 2'), 'Tỷ lệ 20% × 2');
  assert.equal(markdown.normalizeChatMath('Sức khỏe của bạn tốt.'), 'Sức khỏe của bạn tốt.');
});
