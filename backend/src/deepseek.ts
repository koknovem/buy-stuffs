import { config } from './config.js';

export interface GeneratedIngredient {
  name: string;
  icon: string;
}

export interface GeneratedDishDraft {
  title: string;
  icon: string;
  ingredients: GeneratedIngredient[];
}

const cache = new Map<string, { at: number; value: GeneratedDishDraft }>();
const CACHE_TTL_MS = 60 * 60 * 1000;

const SYSTEM_PROMPT = `你係香港朋友夾份購物助手。根據用戶輸入，只回覆有效 JSON（唔好用 markdown code fence）：
{"title":"聽日派對","icon":"🎉","ingredients":[{"name":"杯","icon":"🥤"},{"name":"冰","icon":"🧊"},{"name":"大jar（確認有冇）","icon":"🫙"}]}
規則：
- 所有文字必須用繁體中文（香港用語 / zh-HK），例如用「餸」「豉油」「椰漿」「紙杯」「紙巾」，唔好用簡體
- 即使輸入係日文、英文或其他語言，物品名稱都要翻譯成香港繁體中文；酒類可用香港常用叫法，例如 vodka→伏特加、G士/gin→氈酒
- 輸入可以係菜名、物品名，亦可以係 WhatsApp 式筆記：多行、廣東話、中英夾雜、口語
- 如果係筆記：自己拆出要買嘅物品，每樣獨立一項；唔好將成段筆記當成一件物品
- 筆記寫「有」「暫時有」「已經有」「有半枝／1枝」嘅嘢，當現貨，唔好列入要買，除非筆記明確話要再買
- 筆記寫「要買」「買」「需要」嘅嘢一定要列出
- 筆記寫「唔肯定有冇」「唔知有冇」嘅嘢都要列出，名後面加「（確認有冇）」
- 如果筆記已經列明要買咩，以筆記為準，唔好改寫成無關大餐或成套派對用品；最多補極少量明顯配件（例如買杯可加飲管）
- 如果係菜式：優先列出超市／街市常見要買嘅食材；跳過常備調味（鹽、胡椒、油、水），除非對呢道菜好關鍵；分量約 2–4 人
- 如果只係「派對／party／party supplies」而冇細項：列出要買嘅派對用品同消耗品，例如紙杯、紙碟、紙巾、垃圾袋、冰、飲品、小食、餐具、裝飾
- 如果係單一物品或一般購物需求（例如 cups、紙杯、日用品）：列出該物品同相關常用配件，唔好硬轉成煮餸食材
- 優先列出超市／便利店／街市買得到嘅嘢
- title 要短（約 2–12 字），例如「聽日派對」「番茄炒蛋」
- 物品名要短，可以包含大約數量（例如「紙杯 20個」）
- 每樣物品同主題各一個 emoji
- 最多 20 樣
- JSON 嘅 title 同 name 欄位只用繁體中文，icon 用 emoji`;

function normalizeKey(name: string): string {
  return `zh-HK:v3:${name.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

function sanitizeDraft(raw: unknown): GeneratedDishDraft {
  const obj = raw as { title?: unknown; icon?: unknown; ingredients?: unknown };
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 80) : '';
  const icon = typeof obj.icon === 'string' && obj.icon.trim() ? obj.icon.trim().slice(0, 8) : '🛒';
  const list = Array.isArray(obj.ingredients) ? obj.ingredients : [];
  const ingredients: GeneratedIngredient[] = [];
  for (const item of list.slice(0, 20)) {
    const row = item as { name?: unknown; icon?: unknown };
    const name = typeof row.name === 'string' ? row.name.trim().slice(0, 80) : '';
    if (!name) continue;
    const itemIcon =
      typeof row.icon === 'string' && row.icon.trim() ? row.icon.trim().slice(0, 8) : '🛒';
    ingredients.push({ name, icon: itemIcon });
  }
  return { title, icon, ingredients };
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('Model did not return JSON');
  }
}

async function callDeepSeek(dishName: string): Promise<GeneratedDishDraft> {
  if (!config.deepseekApiKey) {
    throw new Error('DEEPSEEK_API_KEY is not configured');
  }

  const url = `${config.deepseekBaseUrl}/chat/completions`;
  const body = {
    model: config.deepseekModel,
    temperature: 0.4,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: `需求：\n${dishName.trim().slice(0, 800)}\n請用香港繁體中文列出要買嘅物品 JSON。如果輸入係筆記，請自行拆出新物品。`,
      },
    ],
  };

  const doFetch = async (): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      return await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.deepseekApiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let res = await doFetch();
  if (res.status === 429 || res.status >= 500) {
    await new Promise((r) => setTimeout(r, 800));
    res = await doFetch();
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`DeepSeek error ${res.status}: ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('Empty DeepSeek response');
  return sanitizeDraft(extractJson(content));
}

export async function generateBuyList(dishName: string): Promise<GeneratedDishDraft> {
  const key = normalizeKey(dishName);
  if (!key) throw new Error('List name required');

  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.value;
  }

  const draft = await callDeepSeek(dishName);
  cache.set(key, { at: Date.now(), value: draft });
  return draft;
}
