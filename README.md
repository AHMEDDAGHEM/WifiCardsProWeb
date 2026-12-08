# WifiCardsProWeb — نظام إدارة شبكات وكروت MikroTik (NOC & Admin)

منصة ويب مبنية بـ **Next.js + TypeScript + Prisma + SQLite** لإدارة راوترات **MikroTik** وكروت الواي فاي والباقات والمبيعات والديون والـ PPP/VLANs.

## المميزات
- توليد وإدارة دفعات كروت الواي فاي وتصديرها للطباعة (`/print/[id]`)
- إدارة الراوترات والـ PPP والـ VLANs والـ WAN
- تتبع المبيعات والمستهلكين والديون
- تقارير ولوحة تحكم فورية (NOC Live)

## التشغيل المحلي
```bash
cp .env.example .env
npm install
npx prisma db push
npm run dev
```
ثم افتح `http://localhost:3000`.
