// server.js
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/bookfair";

mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(()=>console.log("✅ MongoDB connected"))
  .catch(err=> { console.error("❌ MongoDB connection error:", err); process.exit(1); });

// ---------- Schemas ----------
const Author = mongoose.model("Author", new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  nationality: { type: String, default: "" }
}, { timestamps:true }));

const Publisher = mongoose.model("Publisher", new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  country: { type: String, default: "" }
}, { timestamps:true }));

const Book = mongoose.model("Book", new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  genre: { type: String, default: "" },
  price: { type: Number, default: 0 },
  rating: { type: Number, default: null },
  signing_event: { type: Boolean, default: false },
  reader_interaction: { type: Boolean, default: false },
  author_id: { type: mongoose.Schema.Types.ObjectId, ref: "Author", default: null },
  publisher_id: { type: mongoose.Schema.Types.ObjectId, ref: "Publisher", default: null }
}, { timestamps:true }));

const Workshop = mongoose.model("Workshop", new mongoose.Schema({
  name: { type: String, required: true },
  attendee_count: { type: Number, default: 0 },
  // Optional: allow linking authors who lead/participate in a workshop
  authors: [{ type: mongoose.Schema.Types.ObjectId, ref: "Author" }]
}, { timestamps:true }));

const Panel = mongoose.model("Panel", new mongoose.Schema({
  name: { type: String, required: true },
  authors: [{ type: mongoose.Schema.Types.ObjectId, ref: "Author" }]
}, { timestamps:true }));

const Session = mongoose.model("Session", new mongoose.Schema({
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: "Book", required: true },
  participants: { type: Number, default: 0 },
  date: { type: Date, default: Date.now },
  // optional type field if you want to mark session type: "panel"|"workshop"|"talk"
  type: { type: String, default: "talk" }
}, { timestamps:true }));

const Purchase = mongoose.model("Purchase", new mongoose.Schema({
  visitor_name: { type: String, required: true },
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: "Book", required: true },
  date: { type: Date, default: Date.now },
  amount: { type: Number, default: 0 }
}, { timestamps:true }));

// ---------- Helpers ----------
const toNum = v => {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isNaN(n) ? undefined : n;
};
const toBool = v => {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    return s === "true" || s === "1" || s === "yes";
  }
  return Boolean(v);
};

async function getOrCreateAuthor({ author_id, author_name }) {
  if (author_id && mongoose.Types.ObjectId.isValid(author_id)) {
    const a = await Author.findById(author_id);
    if (a) return a;
  }
  if (author_name && author_name.trim()) {
    let a = await Author.findOne({ name: author_name.trim() });
    if (!a) a = await Author.create({ name: author_name.trim() });
    return a;
  }
  return null;
}

async function getOrCreatePublisher({ publisher_id, publisher_name }) {
  if (publisher_id && mongoose.Types.ObjectId.isValid(publisher_id)) {
    const p = await Publisher.findById(publisher_id);
    if (p) return p;
  }
  if (publisher_name && publisher_name.trim()) {
    let p = await Publisher.findOne({ name: publisher_name.trim() });
    if (!p) p = await Publisher.create({ name: publisher_name.trim() });
    return p;
  }
  return null;
}

// wrapper to catch errors
function wrap(fn){ return (req,res,next)=> Promise.resolve(fn(req,res,next)).catch(next); }

// ---------- Insert endpoints ----------
app.post("/add-author", wrap(async (req,res)=>{
  const { name, nationality } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: "name required" });
  const doc = await Author.create({ name: name.trim(), nationality: nationality || "" });
  res.json(doc);
}));

app.post("/add-publisher", wrap(async (req,res)=>{
  const { name, country } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: "name required" });
  const doc = await Publisher.create({ name: name.trim(), country: country || "" });
  res.json(doc);
}));

app.post("/add-book", wrap(async (req,res)=>{
  const { title, genre, price, rating, signing_event, reader_interaction, author_id, author_name, publisher_id, publisher_name } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: "title required" });
  const author = await getOrCreateAuthor({ author_id, author_name });
  const publisher = await getOrCreatePublisher({ publisher_id, publisher_name });
  const b = await Book.create({
    title: title.trim(),
    genre: genre || "",
    price: toNum(price) ?? 0,
    rating: toNum(rating) ?? null,
    signing_event: toBool(signing_event),
    reader_interaction: toBool(reader_interaction),
    author_id: author ? author._id : undefined,
    publisher_id: publisher ? publisher._id : undefined
  });
  res.json(await Book.findById(b._id).populate("author_id").populate("publisher_id"));
}));

app.post("/add-workshop", wrap(async (req,res)=>{
  // authors may be passed as array of ids or comma-separated names/ids string
  const { name, attendee_count, authors } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: "name required" });
  let arr = [];
  if (Array.isArray(authors)) arr = authors;
  else if (typeof authors === "string" && authors.trim()) arr = authors.split(",").map(s=>s.trim()).filter(Boolean);

  const resolved = [];
  for (const a of arr){
    if (mongoose.Types.ObjectId.isValid(a)) resolved.push(a);
    else {
      let doc = await Author.findOne({ name: a });
      if (!doc) doc = await Author.create({ name: a });
      resolved.push(doc._id);
    }
  }

  const w = await Workshop.create({ name: name.trim(), attendee_count: toNum(attendee_count) || 0, authors: resolved });
  res.json(await Workshop.findById(w._id).populate("authors"));
}));

app.post("/add-panel", wrap(async (req,res)=>{
  // accepts { name, authors: [ids or names] } or authors: "name1, name2"
  const { name, authors } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: "name required" });
  let arr = [];
  if (Array.isArray(authors)) arr = authors;
  else if (typeof authors === "string" && authors.trim()) arr = authors.split(",").map(s=>s.trim()).filter(Boolean);

  if (arr.length === 0) return res.status(400).json({ error: "authors required (ids or names)" });

  const resolved = [];
  for (const a of arr){
    if (mongoose.Types.ObjectId.isValid(a)) resolved.push(a);
    else {
      let doc = await Author.findOne({ name: a });
      if (!doc) doc = await Author.create({ name: a });
      resolved.push(doc._id);
    }
  }

  const p = await Panel.create({ name: name.trim(), authors: resolved });
  res.json(await Panel.findById(p._id).populate("authors"));
}));

app.post("/add-session", wrap(async (req,res)=>{
  const { book_id, participants, date, type } = req.body;
  if (!book_id) return res.status(400).json({ error: "book_id required" });
  if (!mongoose.Types.ObjectId.isValid(book_id)) return res.status(400).json({ error: "invalid book_id" });
  const s = await Session.create({ book_id, participants: toNum(participants) || 0, date: date ? new Date(date) : new Date(), type: type || "talk" });
  res.json(await Session.findById(s._id).populate({ path: "book_id", populate: { path: "author_id publisher_id" } }));
}));

app.post("/add-purchase", wrap(async (req,res)=>{
  const { visitor_name, book_id, amount, date } = req.body;
  if (!visitor_name || !visitor_name.trim()) return res.status(400).json({ error: "visitor_name required" });
  if (!book_id) return res.status(400).json({ error: "book_id required" });
  if (!mongoose.Types.ObjectId.isValid(book_id)) return res.status(400).json({ error: "invalid book_id" });
  const p = await Purchase.create({ visitor_name: visitor_name.trim(), book_id, amount: toNum(amount) || 0, date: date ? new Date(date) : new Date() });
  res.json(await Purchase.findById(p._id).populate({ path: "book_id", populate: { path: "author_id publisher_id" } }));
}));

// ---------- List endpoints ----------
app.get("/authors", wrap(async (req,res)=> res.json(await Author.find().sort({ name:1 }))));
app.get("/publishers", wrap(async (req,res)=> res.json(await Publisher.find().sort({ name:1 }))));
app.get("/books", wrap(async (req,res)=> res.json(await Book.find().populate("author_id").populate("publisher_id").sort({ title:1 }))));
app.get("/workshops", wrap(async (req,res)=> res.json(await Workshop.find().populate("authors").sort({ name:1 }))));
app.get("/panels", wrap(async (req,res)=> res.json(await Panel.find().populate("authors").sort({ name:1 }))));
app.get("/sessions", wrap(async (req,res)=> res.json(await Session.find().populate({ path:"book_id", populate: { path:"author_id publisher_id" } }).sort({ date:-1 }))));
app.get("/purchases", wrap(async (req,res)=> res.json(await Purchase.find().populate({ path:"book_id", populate: { path:"author_id publisher_id" } }).sort({ date:-1 }))));

// ---------- Delete endpoints ----------
async function doDeleteModel(model, id, res){
  if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: "invalid id" });
  const doc = await model.findByIdAndDelete(id);
  res.json({ deleted: !!doc, doc });
}
app.delete("/delete-author/:id", wrap(async (req,res)=> doDeleteModel(Author, req.params.id, res)));
app.delete("/delete-publisher/:id", wrap(async (req,res)=> doDeleteModel(Publisher, req.params.id, res)));
app.delete("/delete-book/:id", wrap(async (req,res)=> doDeleteModel(Book, req.params.id, res)));
app.delete("/delete-workshop/:id", wrap(async (req,res)=> doDeleteModel(Workshop, req.params.id, res)));
app.delete("/delete-panel/:id", wrap(async (req,res)=> doDeleteModel(Panel, req.params.id, res)));
app.delete("/delete-session/:id", wrap(async (req,res)=> doDeleteModel(Session, req.params.id, res)));
app.delete("/delete-purchase/:id", wrap(async (req,res)=> doDeleteModel(Purchase, req.params.id, res)));

// ---------------- QUERIES 1..12 ----------------

// 1. Authors who launched new books (authors referenced by at least one book)
app.get("/query/1", wrap(async (req,res)=>{
  const ids = await Book.distinct("author_id");
  res.json(await Author.find({ _id: { $in: ids }}).sort("name"));
}));


// 2. Publisher with highest book sales (use purchases amounts linked to book -> publisher)
app.get("/query/2", wrap(async (req,res)=>{
  const row = await Purchase.aggregate([
    { $lookup: { from:"books", localField:"book_id", foreignField:"_id", as:"b" }},
    { $unwind:"$b" },
    { $group: { _id:"$b.publisher_id", total:{ $sum:"$amount" }}},
    { $sort:{ total:-1 }}, { $limit:1 }
  ]);
  if (!row.length) return res.json({});
  res.json({ 
    publisher: await Publisher.findById(row[0]._id), 
    totalSales: row[0].total 
  });
}));

// 3. Visitors who attended >5 sessions (approx: sum participants from sessions of purchased books)
app.get("/query/3", wrap(async (req,res)=>{
  const purchases = await Purchase.find().populate("book_id");
  const out = {};

  for (const p of purchases) {
    const sum = await Session.countDocuments({ book_id: p.book_id?._id });
    out[p.visitor_name] = (out[p.visitor_name] || 0) + sum;
  }
  res.json(Object.keys(out).filter(v => out[v] > 5));
}));


// 4. Total sales per publisher (sum of purchase.amount per publisher)
app.get("/query/4", wrap(async (req,res)=>{
  const rows = await Purchase.aggregate([
    { $lookup:{ from:"books", localField:"book_id", foreignField:"_id", as:"b" }},
    { $unwind:"$b" },
    { $group:{ _id:"$b.publisher_id", total:{ $sum:"$amount" }}}
  ]);

  res.json(await Promise.all(rows.map(async r => ({
    publisher: (await Publisher.findById(r._id))?.name || "Unknown",
    totalSales: r.total
  }))));
}));


// 5. Workshops >50 participants
app.get("/query/5", wrap(async (req,res)=>{
  res.json(await Workshop.find({ attendee_count: { $gt: 50 }}));
}));

// 6. Most popular genre among purchases
app.get("/query/6", wrap(async (req,res)=>{
  const rows = await Purchase.aggregate([
    { $lookup:{ from:"books", localField:"book_id", foreignField:"_id", as:"b" }},
    { $unwind:"$b" },
    { $group:{ _id:"$b.genre", count:{ $sum:1 }}},
    { $sort:{ count:-1 }}, { $limit:1 }
  ]);
  res.json(rows[0] || {});
}));


// 7. Authors in multiple workshops
// Approach: count how many distinct workshops contain each author (works if Workshop.authors used)
// fallback: also count authors whose books had multiple sessions.
app.get("/query/7", wrap(async (req,res)=>{
  const ids = await Workshop.aggregate([
    { $unwind:"$authors" },
    { $group:{ _id:"$authors", c:{ $sum:1 }}},
    { $match:{ c:{ $gt:1 }}},
    { $project:{ _id:1 }}
  ]);
  res.json(await Author.find({ _id:{ $in: ids.map(x=>x._id) }}).sort("name"));
}));


// 8. Panels with >=3 authors
app.get("/query/8", wrap(async (req,res)=>{
  const ids = await Panel.aggregate([
    { $project:{ authorsCount:{ $size:{ $ifNull:["$authors",[]] }} }},
    { $match:{ authorsCount:{ $gte:3 }}},
    { $project:{ _id:1 }}
  ]);
  res.json(await Panel.find({ _id:{ $in: ids.map(x=>x._id) }}).populate("authors"));
}));

// 9. Visitors who purchased from >2 publishers
app.get("/query/9", wrap(async (req,res)=>{
  const rows = await Purchase.aggregate([
    { $lookup:{ from:"books", localField:"book_id", foreignField:"_id", as:"b" }},
    { $unwind:"$b" },
    { $group:{ _id:"$visitor_name", pubs:{ $addToSet:"$b.publisher_id" }}},
    { $match:{ "pubs.2": { $exists:true }}}
  ]);
  res.json(rows.map(r => r._id));
}));

// 10. Avg rating per genre
app.get("/query/10", wrap(async (req,res)=>{
  res.json(await Book.aggregate([
    { $match:{ rating:{ $exists:true, $ne:null }}},
    { $group:{ _id:"$genre", avg:{ $avg:"$rating" }, count:{ $sum:1 }}}
  ]));
}));

// 11. Sessions with reader interaction (books with reader_interaction true)
app.get("/query/11", wrap(async (req,res)=>{
  res.json(await Session.aggregate([
    { $lookup:{ from:"books", localField:"book_id", foreignField:"_id", as:"b" }},
    { $unwind:"$b" },
    { $match:{ "b.reader_interaction": true }},
    { $project:{ bookTitle:"$b.title", participants:1, date:1, book_id:"$b._id", author_id:"$b.author_id" }}
  ]));
}));

// 12. Authors who sold books but didn't host signing events
app.get("/query/12", wrap(async (req,res)=>{
  const ids = await Purchase.distinct("book_id");
  const books = await Book.find({ _id:{ $in: ids }, signing_event:false }).populate("author_id");
  const authors = [...new Set(books.map(b => b.author_id?._id).filter(Boolean))];
  res.json(await Author.find({ _id:{ $in: authors }}));
}));


// root + error
app.get("/", (req,res)=> res.send("Book Fair backend running"));
app.use((err, req, res, next)=> { console.error("Unhandled error:", err); res.status(500).json({ error: err.message || "internal" }); });

app.listen(PORT, ()=> console.log(`🚀 Server running on port ${PORT}`));
