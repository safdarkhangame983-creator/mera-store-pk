# میرا اسٹور — Full-stack Ecommerce

یہ پہلے والے demo سے مختلف ہے: اس میں حقیقی server-side database (SQLite)، admin authentication، product CRUD، image upload، orders اور stock management شامل ہیں۔

## چلانے کا طریقہ
1. Node.js 18+ انسٹال کریں۔
2. Terminal میں اس فولڈر میں جائیں۔
3. `npm install`
4. `.env.example` کو `.env` نام دیں اور ADMIN_EMAIL / ADMIN_PASSWORD / SESSION_SECRET اپنی values رکھیں۔
5. `npm start`
6. Browser میں `http://localhost:3000` کھولیں۔
7. Admin: `http://localhost:3000/admin.html`

## Admin
Admin login کے بعد:
- product add/edit/delete
- image upload
- price/description/category/stock
- publish/hide
- orders دیکھنا
- order status بدلنا
- sales/product/order stats

## حقیقی production launch
اس project کو public بنانے کے لیے Node hosting/VPS، domain، HTTPS اور persistent storage درکار ہے۔

## اہم
یہ package آپ کو مکمل working application code دیتا ہے، مگر میں آپ کے behalf پر domain/hosting/payment merchant account نہیں بنا سکتا اور نہ ہی فرضی credentials لگا سکتا ہوں۔
