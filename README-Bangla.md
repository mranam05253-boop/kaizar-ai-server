# Kaizar AI সার্ভার — Render free (সহজ বাংলা)

মস্তিষ্ক = **Groq API**। এই সার্ভার শুধু ছোট Node.js সার্ভার (কোনো package নেই, ২০MB-এর অনেক নিচে)।
কাজ: Groq key লুকিয়ে রাখা + Kaizar AI-এর প্রশ্ন Groq-এ পাঠিয়ে উত্তর আনা।

## ফাইলগুলো
- `server.js` — আসল সার্ভার code
- `package.json` — Render-কে বলে কীভাবে চালাবে
- `render.yaml` — Render-এর সেটিং (free plan)
- `.env.example` — কোন key লাগবে তার নমুনা (আসল key এখানে লিখবে না!)

## Render-এ বসানোর ধাপ (ফোন থেকেই হবে)
1. আগে **GitHub**-এ free account খোলো, নতুন repository বানাও নাম `kaizar-ai-server`, এই ফাইলগুলো upload করো।
   - সাবধান: **API key কোনো ফাইলে লিখবে না, GitHub-এ তুলবে না।**
2. **render.com**-এ free account খোলো (GitHub দিয়ে login করা যায়)।
3. **New → Web Service** → তোমার `kaizar-ai-server` repository বেছে নাও।
4. সেটিং: Runtime **Node**, Build Command **খালি**, Start Command `node server.js`, Instance Type **Free**।
5. **Environment** অংশে যোগ করো:
   - `GROQ_API_KEY` = তোমার নিজের free Groq key (শুধু এখানেই বসাবে, কাউকে পাঠাবে না)
   - `GROQ_MODEL` = `llama-3.3-70b-versatile`
6. **Deploy** চাপ দাও। শেষ হলে একটা link পাবে, যেমন `https://kaizar-ai-server.onrender.com`
7. Link খুলে দেখো: `"ok": true` আর `"keySet": true` দেখালে সার্ভার তৈরি।

## টেস্ট
- ব্রাউজারে link খোলা = সার্ভার বেঁচে আছে কি না।
- Kaizar AI app থেকে প্রশ্ন পাঠালে উত্তর আসবে `POST /chat` দিয়ে: `{ "message": "তোমার প্রশ্ন" }`

## সত্যি কথা
- Free সার্ভার ১৫ মিনিট ব্যবহার না হলে ঘুমিয়ে যায়, জাগতে প্রায় ১ মিনিট লাগে। প্রথম উত্তর দেরি হতে পারে, এটা স্বাভাবিক।
- Groq free limit শেষ হলে উত্তর বন্ধ থাকবে limit ফিরে আসা পর্যন্ত। টাকা লাগবে না, শুধু অপেক্ষা।
- Key কারো সাথে share করবে না — Muse, Meta AI, expert, WhatsApp, কাউকেই না।
- পরে চাইলে `APP_TOKEN` বসিয়ে সার্ভার lock করা যাবে, যাতে অচেনা কেউ তোমার free limit খরচ করতে না পারে।
