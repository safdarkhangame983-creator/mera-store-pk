require("dotenv").config();
const express=require("express");
const session=require("express-session");
const bcrypt=require("bcryptjs");
const Database=require("better-sqlite3");
const multer=require("multer");
const path=require("path");
const fs=require("fs");

const app=express();
const PORT=process.env.PORT||3000;
const db=new Database("store.db");
db.pragma("journal_mode = WAL");

fs.mkdirSync(path.join(__dirname,"public","uploads"),{recursive:true});

db.exec(`
`);

const adminEmail=process.env.ADMIN_EMAIL||"admin@example.com";
const adminPassword=process.env.ADMIN_PASSWORD||"ChangeThisPassword123!";
const exists=db.prepare("SELECT id FROM admins WHERE email=?").get(adminEmail);
if(!exists){
  db.prepare("INSERT INTO admins(email,password_hash) VALUES(?,?)").run(adminEmail,bcrypt.hashSync(adminPassword,12));
}

const defaults=[
["پروڈکٹ 1","General",2500,"اپنی پروڈکٹ کی تفصیل یہاں لکھیں۔","",10],
["پروڈکٹ 2","General",1800,"اپنی دوسری پروڈکٹ کی تفصیل یہاں لکھیں۔","",10]
];
if(db.prepare("SELECT COUNT(*) c FROM products").get().c===0){
  for(const p of defaults) db.prepare("INSERT INTO products(name,category,price,description,image,stock) VALUES(?,?,?,?,?,?)").run(...p);
}

app.use(express.json({limit:"2mb"}));
app.use(express.urlencoded({extended:true}));
app.use(session({
  secret:process.env.SESSION_SECRET||"replace-me",
  resave:false,saveUninitialized:false,
  cookie:{httpOnly:true,sameSite:"lax",secure:false,maxAge:1000*60*60*8}
}));
const upload=multer({dest:path.join(__dirname,"public","uploads"),limits:{fileSize:5*1024*1024}});

function auth(req,res,next){if(req.session.adminId)return next();res.status(401).json({error:"Unauthorized"});}
function safeProduct(r){return {...r,active:!!r.active};}

app.get("/api/store",(req,res)=>res.json({
  name:process.env.STORE_NAME||"میرا اسٹور",
  whatsapp:process.env.WHATSAPP_NUMBER||"",
  payments:{
    jazzcash:process.env.JAZZCASH_INSTRUCTIONS||"",
    easypaisa:process.env.EASYPAISA_INSTRUCTIONS||"",
  }
}));
app.get("/api/products",(req,res)=>res.json(db.prepare("SELECT * FROM products WHERE active=1 ORDER BY id DESC").all().map(safeProduct)));

app.post("/api/login",(req,res)=>{
  const {email,password}=req.body||{};
  const a=db.prepare("SELECT * FROM admins WHERE email=?").get(email);
  if(!a||!bcrypt.compareSync(password||"",a.password_hash)) return res.status(401).json({error:"غلط email یا password"});
  req.session.adminId=a.id; res.json({ok:true});
});
app.post("/api/logout",(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/me",(req,res)=>res.json({loggedIn:!!req.session.adminId}));

app.get("/api/admin/products",auth,(req,res)=>res.json(db.prepare("SELECT * FROM products ORDER BY id DESC").all().map(safeProduct)));
app.post("/api/admin/products",auth,(req,res)=>{
  const {name,category="General",price,description="",image="",stock=0,active=true}=req.body;
  if(!name||price===undefined) return res.status(400).json({error:"نام اور قیمت ضروری ہیں"});
  const info=db.prepare("INSERT INTO products(name,category,price,description,image,stock,active) VALUES(?,?,?,?,?,?,?)")
    .run(name,category,Number(price),description,image,Number(stock),active?1:0);
  res.json(db.prepare("SELECT * FROM products WHERE id=?").get(info.lastInsertRowid));
});
app.put("/api/admin/products/:id",auth,(req,res)=>{
  const {name,category,price,description,image,stock,active}=req.body;
  db.prepare("UPDATE products SET name=?,category=?,price=?,description=?,image=?,stock=?,active=? WHERE id=?")
    .run(name,category,Number(price),description||"",image||"",Number(stock||0),active?1:0,req.params.id);
  res.json({ok:true});
});
app.delete("/api/admin/products/:id",auth,(req,res)=>{
  db.prepare("DELETE FROM products WHERE id=?").run(req.params.id);res.json({ok:true});
});
app.post("/api/admin/upload",auth,upload.single("image"),(req,res)=>{
  if(!req.file)return res.status(400).json({error:"Image required"});
  const ext=path.extname(req.file.originalname).toLowerCase().replace(/[^a-z0-9.]/g,"");
  const newName=req.file.filename+(ext||".jpg");
  fs.renameSync(req.file.path,path.join(req.file.destination,newName));
  res.json({url:"/uploads/"+newName});
});

app.post("/api/orders",(req,res)=>{
  const {customerName,phone,address,paymentMethod,items}=req.body||{};
  if(!customerName||!phone||!address||!paymentMethod||!Array.isArray(items)||!items.length) return res.status(400).json({error:"تمام order fields ضروری ہیں"});
  let total=0, finalItems=[];
  const get=db.prepare("SELECT * FROM products WHERE id=? AND active=1");
  const reduce=db.prepare("UPDATE products SET stock=stock-? WHERE id=? AND stock>=?");
  const tx=db.transaction(()=>{
    for(const item of items){
      const p=get.get(item.id);
      const qty=Math.max(1,Number(item.qty)||1);
      if(!p||p.stock<qty) throw new Error("ایک یا زیادہ products out of stock ہیں");
      total+=p.price*qty;
      finalItems.push({id:p.id,name:p.name,price:p.price,qty});
    }
    for(const x of finalItems) reduce.run(x.qty,x.id,x.qty);
    const info=db.prepare("INSERT INTO orders(customer_name,phone,address,payment_method,items_json,total) VALUES(?,?,?,?,?,?)")
      .run(customerName,phone,address,paymentMethod,JSON.stringify(finalItems),total);
    return info.lastInsertRowid;
  });
  try{const id=tx();res.json({ok:true,orderId:id,total});}catch(e){res.status(400).json({error:e.message});}
});
app.get("/api/admin/orders",auth,(req,res)=>{
  const rows=db.prepare("SELECT * FROM orders ORDER BY id DESC").all().map(x=>({...x,items:JSON.parse(x.items_json)}));
  res.json(rows);
});
app.patch("/api/admin/orders/:id",auth,(req,res)=>{
  const allowed=["Pending","Confirmed","Shipped","Delivered","Cancelled"];
  if(!allowed.includes(req.body.status)) return res.status(400).json({error:"Invalid status"});
  db.prepare("UPDATE orders SET status=? WHERE id=?").run(req.body.status,req.params.id);
  res.json({ok:true});
});
app.get("/api/admin/stats",auth,(req,res)=>{
  const totalOrders=db.prepare("SELECT COUNT(*) c FROM orders").get().c;
  const sales=db.prepare("SELECT COALESCE(SUM(total),0) s FROM orders WHERE status!='Cancelled'").get().s;
  const products=db.prepare("SELECT COUNT(*) c FROM products").get().c;
  res.json({totalOrders,sales,products});
});

app.use(express.static(path.join(__dirname,"public")));
app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT,()=>console.log(`Mera Store running on http://localhost:${PORT}`));
