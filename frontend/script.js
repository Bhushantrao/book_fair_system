// script.js
const API = (document.getElementById('backendUrl')?.textContent || "http://localhost:5000").trim();

async function apiGet(path){
  const r = await fetch(API + path);
  if(!r.ok) throw new Error(await r.text());
  return r.json();
}
async function apiPost(path, body){
  const r = await fetch(API + path, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
  if(!r.ok) throw new Error(await r.text());
  return r.json();
}
async function apiDelete(path){
  const r = await fetch(API + path, { method:'DELETE' });
  if(!r.ok) throw new Error(await r.text());
  return r.json();
}
function show(msg){ alert(msg); }

// refresh selects
async function refreshDropdowns(){
  try {
    const [authors, publishers, books] = await Promise.all([ apiGet('/authors'), apiGet('/publishers'), apiGet('/books') ]);
    const aSel = document.getElementById('book_author_select'); aSel.innerHTML = '<option value="">— select author —</option>';
    authors.forEach(a => aSel.innerHTML += `<option value="${a._id}">${a.name} (${a._id.slice(0,6)})</option>`);
    const pSel = document.getElementById('book_publisher_select'); pSel.innerHTML = '<option value="">— select publisher —</option>';
    publishers.forEach(p => pSel.innerHTML += `<option value="${p._id}">${p.name} (${p._id.slice(0,6)})</option>`);

    const sessionBook = document.getElementById('session_book_select'); sessionBook.innerHTML = '<option value="">— select book —</option>';
    const purchaseBook = document.getElementById('purchase_book_select'); purchaseBook.innerHTML = '<option value="">— select book —</option>';
    books.forEach(b => {
      const label = `${b.title} — ${b.author_id?.name || 'Unknown'}`;
      sessionBook.innerHTML += `<option value="${b._id}">${label}</option>`;
      purchaseBook.innerHTML += `<option value="${b._id}">${label}</option>`;
    });
  } catch(e){
    console.error("refreshDropdowns err", e);
  }
}
refreshDropdowns();

// Add functions
async function addAuthor(){
  const name = document.getElementById('author_name').value.trim();
  const nationality = document.getElementById('author_nationality').value.trim();
  if(!name) return show("author name required");
  const doc = await apiPost('/add-author',{ name, nationality });
  document.getElementById('author_name').value=''; document.getElementById('author_nationality').value='';
  show("Author added: " + (doc.name || doc._id));
  await refreshDropdowns();
}

async function addPublisher(){
  const name = document.getElementById('publisher_name').value.trim();
  const country = document.getElementById('publisher_country').value.trim();
  if(!name) return show("publisher name required");
  const doc = await apiPost('/add-publisher',{ name, country });
  document.getElementById('publisher_name').value=''; document.getElementById('publisher_country').value='';
  show("Publisher added: " + (doc.name || doc._id));
  await refreshDropdowns();
}

async function addBook(){
  const title = document.getElementById('book_title').value.trim();
  const author_select = document.getElementById('book_author_select').value;
  const author_text = document.getElementById('book_author_text').value.trim();
  const publisher_select = document.getElementById('book_publisher_select').value;
  const publisher_text = document.getElementById('book_publisher_text').value.trim();
  const genre = document.getElementById('book_genre').value.trim();
  const price = document.getElementById('book_price').value;
  const rating = document.getElementById('book_rating').value;
  const signing = document.getElementById('book_signing').checked;
  const interaction = document.getElementById('book_interaction').checked;

  if(!title) return show("book title required");
  const payload = { title, genre, price, rating, signing_event: signing, reader_interaction: interaction };
  if(author_select) payload.author_id = author_select; else if(author_text) payload.author_name = author_text;
  if(publisher_select) payload.publisher_id = publisher_select; else if(publisher_text) payload.publisher_name = publisher_text;

  const doc = await apiPost('/add-book', payload);
  ['book_title','book_genre','book_price','book_rating','book_author_text','book_publisher_text'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('book_signing').checked=false; document.getElementById('book_interaction').checked=false;
  show("Book added: " + (doc.title || doc._id));
  await refreshDropdowns();
}

async function addPanel(){
  const name = document.getElementById('panel_name').value.trim();
  const authorsRaw = document.getElementById('panel_authors').value.trim();
  if(!name) return show("panel name required");
  if(!authorsRaw) return show("enter at least one author (name or id)");
  // create array, accept ids or names
  const authors = authorsRaw.split(",").map(s=>s.trim()).filter(Boolean);
  const doc = await apiPost('/add-panel', { name, authors });
  document.getElementById('panel_name').value=''; document.getElementById('panel_authors').value='';
  show("Panel added: " + (doc.name || doc._id));
  fetchAll('panels');
  await refreshDropdowns();
}

async function addWorkshop(){
  const name = document.getElementById('workshop_name').value.trim();
  const count = document.getElementById('workshop_count').value;
  const authorsRaw = document.getElementById('workshop_authors')?.value?.trim() || "";
  if(!name) return show("workshop name required");
  const authors = authorsRaw ? authorsRaw.split(",").map(s=>s.trim()).filter(Boolean) : [];
  const doc = await apiPost('/add-workshop', { name, attendee_count: Number(count||0), authors });
  document.getElementById('workshop_name').value=''; document.getElementById('workshop_count').value=''; if(document.getElementById('workshop_authors')) document.getElementById('workshop_authors').value='';
  show("Workshop added: " + (doc.name || doc._id));
  fetchAll('workshops');
  await refreshDropdowns();
}

async function addSession(){
  const book_id = document.getElementById('session_book_select').value;
  const participants = document.getElementById('session_participants').value;
  const date = document.getElementById('session_date').value;
  const type = document.getElementById('session_type')?.value || 'talk';
  if(!book_id) return show("select book for session");
  const doc = await apiPost('/add-session', { book_id, participants: Number(participants||0), date: date || new Date(), type });
  document.getElementById('session_participants').value=''; document.getElementById('session_date').value='';
  show("Session added: " + (doc._id || "ok"));
  fetchAll('sessions');
}

async function addPurchase(){
  const visitor = document.getElementById('purchase_visitor').value.trim();
  const book_id = document.getElementById('purchase_book_select').value;
  const amount = document.getElementById('purchase_amount').value;
  if(!visitor || !book_id) return show("visitor and book required");
  const doc = await apiPost('/add-purchase', { visitor_name: visitor, book_id, amount: Number(amount||0), date: new Date() });
  document.getElementById('purchase_visitor').value=''; document.getElementById('purchase_amount').value='';
  show("Purchase added: " + (doc._id || "ok"));
  fetchAll('purchases');
}

// fetch & render
async function fetchAll(kind){
  const listArea = document.getElementById('listArea');
  listArea.innerHTML = "Loading...";
  try {
    const data = await apiGet('/' + kind);
    renderList(kind, data);
  } catch(err){
    listArea.innerHTML = "Error: " + err.message;
    console.error(err);
  }
}
function renderList(kind, data){
  const listArea = document.getElementById('listArea');
  listArea.innerHTML = '';
  if(!Array.isArray(data)) data = [data];
  if(!data.length){ listArea.innerHTML = '<div class="itemCard">No results</div>'; return; }
  data.forEach(item=>{
    const card = document.createElement('div'); card.className='itemCard';
    const left = document.createElement('div');
    const title = document.createElement('div'); title.textContent = item.title || item.name || (item.visitor_name ? `Purchase: ${item.visitor_name}` : item._id);
    const meta = document.createElement('div'); meta.style.opacity = 0.8; meta.textContent = Object.keys(item).filter(k=>['_id','name','title','visitor_name'].indexOf(k)===-1).map(k=>`${k}: ${String(item[k]).slice(0,40)}`).join(' | ');
    left.appendChild(title); left.appendChild(meta);
    const right = document.createElement('div');
    const viewBtn = document.createElement('button'); viewBtn.className='smallBtn'; viewBtn.textContent='View JSON';
    viewBtn.onclick = ()=> document.getElementById('jsonPreview').textContent = JSON.stringify(item, null, 2);
    const delBtn = document.createElement('button'); delBtn.className='smallBtn'; delBtn.textContent='Delete';
    delBtn.onclick = async ()=> {
      if(!confirm('Delete this record?')) return;
      const map = { authors:'author', publishers:'publisher', books:'book', workshops:'workshop', panels:'panel', sessions:'session', purchases:'purchase' };
      const route = map[kind] || kind.replace(/s$/,'');
      await apiDelete(`/delete-${route}/${item._id}`);
      show('Deleted');
      fetchAll(kind);
      refreshDropdowns();
    };
    right.appendChild(viewBtn); right.appendChild(delBtn);
    card.appendChild(left); card.appendChild(right);
    listArea.appendChild(card);
  });
  document.getElementById('jsonPreview').textContent = JSON.stringify(data[0], null, 2);
}

// queries
async function runQuery(n){
  const out = document.getElementById('queryOutput');
  out.textContent = 'Loading...';
  try {
    const res = await apiGet(`/query/${n}`);
    out.textContent = JSON.stringify(res, null, 2);
  } catch(e){
    out.textContent = 'Query error: ' + e.message;
    console.error(e);
  }
}
