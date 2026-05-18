import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, deleteDoc, doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyBgzvkR1AeaWQlaKhYVVmP1_AdVuDaxkdM",
    authDomain: "pc-store-17800.firebaseapp.com",
    projectId: "pc-store-17800",
    storageBucket: "pc-store-17800.firebasestorage.app",
    messagingSenderId: "20308842126",
    appId: "1:20308842126:web:ef51359a014257ac2b1bdf",
    measurementId: "G-D2YQX71EM6"
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);

// Completely empty array; will be populated strictly from Firestore
let MASTER_PRODUCTS = [];

// ──────────────────────────────────────────────
// SMART CATEGORY NORMALIZATION (The Synonym Fix)
// Maps any category string (EN/AR/shorthand) → canonical key used by the app
// ──────────────────────────────────────────────
function normalizeCategoryName(cat) {
    if (!cat) return "other";
    const c = cat.toLowerCase().trim();
    if (c.includes("cpu") || c.includes("processor") || c.includes("بروسيسور") || c.includes("معالج")) return "cpu";
    if (c.includes("gpu") || c.includes("graphics") || c.includes("شاشة") || c.includes("كارت")) return "gpu";
    if (c.includes("ram") || c.includes("memory") || c.includes("رام")) return "ram";
    return c;
}

const translations = {
    en: {
        searchPlaceholder: "Search...", newArrivals: "New Arrivals", hotDeals: "Hot Deals", addToCart: "Add to Cart",
        specs: "Technical Specifications", heroTitle: "Next-Gen Performance",
        heroSub: "Upgrade your battle station with the latest hardware.", shopNow: "Shop Now",
        back: "Back to Store", pcParts: "PC Parts", processors: "Processors", gpu: "Graphics Cards",
        motherboards: "Motherboards", ram: "RAM", accessories: "Accessories", featuredBuilds: "Featured Builds",
        viewBuild: "View Build Details", all: "All", headsets: "Headsets", chairs: "Chairs", ups: "UPS",
        compare: "Compare", addedCompare: "Added to Compare", aboutUs: "About Us", contact: "Contact",
        language: "Language", appearance: "Appearance", lightMode: "Light", darkMode: "Dark", systemAuto: "System Auto",
        realWarranty: "Real Warranty", fastDelivery: "Fast Delivery", techSupport: "Specialized Support",
        buildOfMonth: "Build of the Month", compareItems: "Compare Items", compareNow: "Compare Now",
        buildPc: "Build Your PC", keyboards: "Keyboards", mice: "Mice",
        noProducts: "No products available in this section",
        myCart: "My Cart", orderSummary: "Order Summary", subtotal: "Subtotal", total: "Total",
        checkout: "Proceed to Checkout", itemAdded: "Item added to cart!", cartEmpty: "Your cart is empty."
    },
    ar: {
        searchPlaceholder: "بحث...", newArrivals: "وصل حديثاً", hotDeals: "عروض مميزة", addToCart: "أضف إلى السلة",
        specs: "المواصفات التقنية", heroTitle: "أداء الجيل القادم",
        heroSub: "قم بترقية محطة اللعب الخاصة بك بأحدث العتاد.", shopNow: "تسوق الآن",
        back: "العودة للمتجر", pcParts: "قطع الـ PC", processors: "المعالجات", gpu: "كروت الشاشة",
        motherboards: "لوحات الأم", ram: "RAM", accessories: "الإكسسوارات", featuredBuilds: "تجميعة الشهر",
        viewBuild: "عرض تفاصيل التجميعة", all: "الكل", headsets: "سماعات", chairs: "كراسي قيمنج",
        ups: "مزودات طاقة (UPS)", compare: "مقارنة", addedCompare: "تمت الإضافة للمقارنة", aboutUs: "من نحن",
        contact: "اتصل بنا", language: "اللغة", appearance: "المظهر", lightMode: "فاتح", darkMode: "داكن",
        systemAuto: "تلقائي", realWarranty: "ضمان حقيقي", fastDelivery: "توصيل سريع",
        techSupport: "دعم فني متخصص", buildOfMonth: "تجميعة الشهر", compareItems: "عناصر المقارنة",
        compareNow: "قارن الآن", buildPc: "ابنِ تجميعتك", keyboards: "كيبوردات", mice: "ماوسات",
        noProducts: "لا توجد منتجات حالياً في هذا القسم",
        myCart: "سلة المشتريات", orderSummary: "ملخص الطلب", subtotal: "المجموع الفرعي", total: "المجموع الإجمالي",
        checkout: "إتمام الطلب", itemAdded: "تمت إضافة المنتج للسلة!", cartEmpty: "سلة المشتريات فارغة."
    }
};

class StoreApp {
    constructor() {
        this.lang = localStorage.getItem('lang') || 'en';
        this.themePreference = localStorage.getItem('themePreference') || 'dark';
        this.theme = 'dark';
        this.comparedProducts = [];
        this.cart = JSON.parse(localStorage.getItem('cart')) || [];
        this.currentCategory = 'all';
        this.currentBrand = 'All';
        this.currentSubFilter = 'all';
        this.applyLanguagePreference();
        this.applyThemePreference(this.themePreference);
        this.init();
    }

    // Helper: find a product by id (handles both numeric and string IDs)
    findProduct(id) {
        return MASTER_PRODUCTS.find(x => x.id == id);
    }

    getNoProductsHTML() {
        const msg = translations[this.lang].noProducts;
        return `<h2 class="no-products" style="grid-column:1/-1;color:var(--text-muted);text-align:center;padding:40px;font-size:1.3rem;">${msg}</h2>`;
    }

    initScrollAnimations() {
        const obs = new IntersectionObserver(entries => {
            entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('is-visible'); });
        }, { threshold: 0.1 });
        setTimeout(() => document.querySelectorAll('.fade-in-section').forEach(el => obs.observe(el)), 100);
    }

    applyLanguagePreference() {
        if (!localStorage.getItem('lang')) {
            const s = navigator.language || navigator.userLanguage;
            if (s && s.toLowerCase().startsWith('ar')) this.lang = 'ar';
        }
        document.documentElement.setAttribute('dir', this.lang === 'ar' ? 'rtl' : 'ltr');
        document.documentElement.setAttribute('lang', this.lang);
    }

    applyThemePreference(pref) {
        this.themePreference = pref;
        localStorage.setItem('themePreference', pref);
        if (pref === 'auto') {
            const pd = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
            this.theme = pd ? 'dark' : 'light';
            window.matchMedia('(prefers-color-scheme: dark)').onchange = (e) => {
                if (this.themePreference === 'auto') { this.theme = e.matches ? 'dark' : 'light'; document.body.setAttribute('data-theme', this.theme); }
            };
        } else { this.theme = pref; }
        document.body.setAttribute('data-theme', this.theme);
        const ts = document.getElementById('themeSelect');
        if (ts) ts.value = pref;
    }

    init() {
        this.setupEventListeners();
        const urlParams = new URLSearchParams(window.location.search);
        const category = urlParams.get('category');
        if (category) {
            document.querySelectorAll('.view').forEach(v => { v.classList.remove('active'); v.style.display = 'none'; });
            this.showCategoryView(category, urlParams.get('brand') || 'All');
        } else {
            document.querySelectorAll('.view').forEach(v => { v.classList.remove('active'); v.style.display = 'none'; });
            document.getElementById('home-view').classList.add('active');
            document.getElementById('home-view').style.display = 'block';
            this.renderProducts();
            this.renderAccessories();
        }
        this.applyTranslations();
        this.initScrollAnimations();
        this.updateCartBadge();
        document.getElementById('sideLangToggle').textContent = this.lang === 'en' ? 'عربي' : 'EN';
    }

    setupEventListeners() {
        document.getElementById('themeSelect').addEventListener('change', e => this.applyThemePreference(e.target.value));
        document.getElementById('sideLangToggle').addEventListener('click', () => this.toggleLanguage());
        const si = document.getElementById('searchInput');
        if (si) si.addEventListener('input', e => this.handleSearch(e.target.value));
        document.getElementById('menuToggle').addEventListener('click', () => this.openMenu());
        document.getElementById('closeMenu').addEventListener('click', () => this.closeMenu());
        document.getElementById('menuOverlay').addEventListener('click', () => this.closeMenu());

        document.querySelectorAll('.primary-filters .filter-btn').forEach(btn => {
            btn.addEventListener('click', e => {
                e.preventDefault();
                const t = e.currentTarget;
                const rawCat = t.dataset.filter;
                const cat = (rawCat === 'all' || rawCat === 'الكل') ? 'all' : normalizeCategoryName(rawCat);
                document.querySelectorAll('.primary-filters .filter-btn').forEach(b => b.classList.remove('active'));
                t.classList.add('active');
                this.renderAccessories(cat);
            });
        });

        // Admin form toggle is handled by inline onclick in index.html
        // No duplicate listener needed here — the inline handler on #toggleAdminBtn
        // directly toggles #adminFormContainer visibility within the side menu.
    }

    showCategoryView(category, activeBrand = 'All') {
        // Normalize the category once at the entry point so everything downstream is consistent
        category = normalizeCategoryName(category);
        document.querySelectorAll('.view').forEach(v => { v.classList.remove('active'); v.style.display = 'none'; });
        const cv = document.getElementById('category-view');
        cv.style.display = 'block';
        setTimeout(() => cv.classList.add('active'), 50);
        window.scrollTo(0, 0);
        this.currentCategory = category;
        this.currentBrand = activeBrand;
        this.currentSubFilter = 'all';

        const catT = { cpu: 'Processors', gpu: 'Graphics Cards', motherboard: 'Motherboards', ram: 'RAM', keyboard: 'Keyboards', mouse: 'Mice', headset: 'Headsets', ups: 'UPS', chair: 'Chairs' };
        const arT = { cpu: 'المعالجات', gpu: 'كروت الشاشة', motherboard: 'لوحات الأم', ram: 'RAM', keyboard: 'كيبوردات', mouse: 'ماوسات', headset: 'سماعات', ups: 'مزودات طاقة (UPS)', chair: 'كراسي قيمنج' };
        const te = document.getElementById('categoryTitle');
        let dt = this.lang === 'en' ? (catT[category] || category) : (arT[category] || category);
        if ((category === 'cpu' || category === 'gpu') && activeBrand !== 'All') dt += ` (${activeBrand})`;
        te.textContent = dt;

        const taskbar = document.getElementById('brandTaskbar');
        let tf = ['All'];
        const baseBrand = activeBrand;

        if (category === 'cpu') {
            if (activeBrand.toLowerCase() === 'intel') tf = ['All', 'i3', 'i5', 'i7', 'i9'];
            else if (activeBrand.toLowerCase() === 'amd') tf = ['All', 'Ryzen 3', 'Ryzen 5', 'Ryzen 7', 'Ryzen 9'];
            else tf = ['All', 'Intel', 'AMD'];
        } else if (category === 'gpu') {
            if (activeBrand.toLowerCase() === 'nvidia' || activeBrand.toLowerCase() === 'amd') tf = ['All', 'ASUS', 'MSI', 'Gigabyte'];
            else tf = ['All', 'NVIDIA', 'AMD'];
        } else if (category === 'ram') tf = ['All', '8GB', '16GB', '32GB', '64GB'];
        else if (category === 'motherboard') tf = ['All', 'ASUS', 'MSI', 'Gigabyte', 'ASRock'];
        else if (category === 'keyboard') tf = ['All', 'Logitech', 'Razer', 'Redragon', 'Corsair', 'Keychron'];
        else if (category === 'mouse') tf = ['All', 'Logitech', 'Razer', 'SteelSeries', 'Glorious', 'Zowie'];
        else if (category === 'headset') tf = ['All', 'HyperX', 'SteelSeries', 'Logitech', 'Razer'];
        else if (category === 'ups') tf = ['All', 'Online', 'Offline'];
        else if (category === 'chair') tf = ['All', 'Medical', 'Gaming', 'Office'];

        taskbar.innerHTML = '';
        const arFilterTrans = { 'All': 'الكل', 'Medical': 'طبي', 'Gaming': 'قيمنج', 'Office': 'مكتبي', 'Online': 'اونلاين', 'Offline': 'اوفلاين' };

        tf.forEach(filter => {
            const btn = document.createElement('button');
            btn.className = `filter-btn compact-filter-btn ${filter === 'All' ? 'active' : ''}`;
            btn.dataset.filter = filter.toLowerCase();
            btn.textContent = this.lang === 'ar' ? (arFilterTrans[filter] || filter) : filter;

            btn.addEventListener('click', e => {
                e.preventDefault();
                taskbar.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                e.currentTarget.classList.add('active');
                const sv = e.currentTarget.dataset.filter;
                this.currentSubFilter = sv;
                console.log("Taskbar clicked, data-filter:", sv);
                this.renderCategoryGrid(category, baseBrand, sv);
            });
            taskbar.appendChild(btn);
        });

        this.renderCategoryGrid(category, baseBrand, 'all');
    }

    renderCategoryGrid(category, baseBrand, subFilter) {
        const grid = document.getElementById('category-grid');
        if (!grid) return;
        grid.innerHTML = '';

        // Use normalizeCategoryName so products added via admin (any synonym) always match
        const normCat = normalizeCategoryName(category);
        let filtered = MASTER_PRODUCTS.filter(p => normalizeCategoryName(p.category) === normCat);

        if (baseBrand && baseBrand.toLowerCase() !== 'all') {
            filtered = filtered.filter(p => (p.brand || '').toLowerCase() === baseBrand.toLowerCase());
        }

        if (subFilter && subFilter.toLowerCase() !== 'all') {
            const sv = subFilter.toLowerCase();
            filtered = filtered.filter(p => {
                return (p.brand || '').toLowerCase() === sv || (p.tier || '').toLowerCase() === sv || (p.type || '').toLowerCase() === sv;
            });
        }

        console.log(`Category grid [${normCat}]:`, filtered.length, 'products');

        if (filtered.length === 0) { grid.innerHTML = this.getNoProductsHTML(); }
        else { filtered.forEach(p => grid.appendChild(this.createProductCard(p))); }
        this.initScrollAnimations();
    }

    renderAccessories(filterValue = 'all') {
        const grid = document.getElementById('accessories-grid');
        if (!grid) return;
        grid.innerHTML = '';

        const si = document.getElementById('searchInput');
        const sq = si ? si.value.toLowerCase() : '';
        const accCats = ['mouse', 'keyboard', 'headset', 'chair', 'ups'];

        // Normalize both sides so synonyms match correctly
        let filtered = MASTER_PRODUCTS.filter(p => accCats.includes(normalizeCategoryName(p.category)));

        if (filterValue && filterValue.toLowerCase() !== 'all') {
            const normFilter = normalizeCategoryName(filterValue);
            filtered = filtered.filter(p => normalizeCategoryName(p.category) === normFilter);
        }
        if (sq) { filtered = filtered.filter(p => (p.name || '').toLowerCase().includes(sq)); }

        if (filtered.length === 0) { grid.innerHTML = this.getNoProductsHTML(); }
        else { filtered.forEach(p => grid.appendChild(this.createProductCard(p))); }
        this.initScrollAnimations();
    }

    renderProducts(filter = '') {
        const na = document.getElementById('new-arrivals-grid');
        const hd = document.getElementById('hot-deals-grid');
        if (!na || !hd) return;
        na.innerHTML = '';
        hd.innerHTML = '';
        const fl = filter.toLowerCase();
        let c = 0;

        MASTER_PRODUCTS.forEach(p => {
            if (filter && !(p.name || '').toLowerCase().includes(fl)) return;
            const card = this.createProductCard(p);
            if (c % 2 === 0) { if (na.children.length < 4) na.appendChild(card); }
            else { if (hd.children.length < 4) hd.appendChild(card); }
            c++;
        });

        if (na.innerHTML === '') na.innerHTML = this.getNoProductsHTML();
        if (hd.innerHTML === '') hd.innerHTML = this.getNoProductsHTML();
        this.initScrollAnimations();
    }

    createProductCard(product) {
        const div = document.createElement('div');
        div.className = 'card fade-in-section product-card';
        // Stamp the normalized category as a data attribute for DOM-level filtering
        const normCat = normalizeCategoryName(product.category);
        div.setAttribute('data-category', normCat);
        const cc = this.comparedProducts.includes(product.id) ? 'active' : '';
        const d = translations[this.lang];
        const pid = typeof product.id === 'string' ? `'${product.id}'` : product.id;
        // Unify image field: Firestore saves as imageURL, legacy uses image
        const imgSrc = product.imageURL || product.image || 'https://via.placeholder.com/300x240?text=No+Image';
        div.innerHTML = `
            <button class="card-compare-btn ${cc}" onclick="app.compareProduct(event,${pid})" aria-label="${d.compare}" title="${d.compare}"><i class="fas fa-balance-scale"></i></button>
            <div class="card-admin-actions">
                <button class="card-admin-btn edit-btn" onclick="app.editProduct(event,${pid})" title="Edit"><i class="fas fa-pencil-alt"></i></button>
                <button class="card-admin-btn delete-btn" onclick="app.deleteProduct(event,${pid})" title="Delete"><i class="fas fa-trash"></i></button>
            </div>
            <div class="card-img-wrap" onclick="app.showProduct(${pid})"><img src="${imgSrc}" alt="${product.name}" class="card-img" onerror="this.src='https://via.placeholder.com/300x240?text=No+Image'"></div>
            <div class="card-content" onclick="app.showProduct(${pid})" style="cursor:pointer;">
                <h3 class="card-title">${product.name}</h3>
                <div class="card-price">${product.price}</div>
                <span style="color:var(--text-muted);font-size:0.88rem;">${product.brand || ''}</span>
            </div>
            <button class="btn btn-primary btn-full" style="margin-top:15px;" onclick="app.addToCart(event,${pid})">
                <i class="fas fa-shopping-cart"></i> <span data-i18n="addToCart">${d.addToCart}</span>
            </button>
        `;
        return div;
    }

    async deleteProduct(event, id) {
        event.stopPropagation();
        const confirmed = confirm('Delete this product? This cannot be undone.');
        if (!confirmed) return;
        try {
            await deleteDoc(doc(db, 'products', String(id)));
            console.log('Product deleted:', id);
            app.showToast('Product deleted successfully!');
        } catch (err) {
            console.error('Delete failed:', err);
            alert('Error deleting product: ' + err.message);
        }
    }

    async editProduct(event, id) {
        event.stopPropagation();
        const product = this.findProduct(id);
        if (!product) return;
        const newName = prompt('Edit product name:', product.name);
        if (newName === null) return; // user cancelled
        const newPriceRaw = prompt('Edit price (number only, e.g. 499):', parseFloat((product.price || '0').replace(/[^0-9.]/g, '')));
        if (newPriceRaw === null) return;
        const newImageURL = prompt('Edit image URL:', product.imageURL || product.image || '');
        if (newImageURL === null) return;
        try {
            const updates = {
                name: newName.trim() || product.name,
                price: '$' + parseFloat(newPriceRaw).toFixed(2),
                imageURL: newImageURL.trim() || product.imageURL || product.image || ''
            };
            await updateDoc(doc(db, 'products', String(id)), updates);
            console.log('Product updated:', id, updates);
            app.showToast('Product updated successfully!');
        } catch (err) {
            console.error('Update failed:', err);
            alert('Error updating product: ' + err.message);
        }
    }

    /* Cart Logic */
    addToCart(event, id) {
        event.stopPropagation();
        event.preventDefault();

        const p = this.findProduct(id);
        if (!p) return;

        const existingItem = this.cart.find(item => item.id === id);
        if (existingItem) {
            existingItem.quantity += 1;
        } else {
            this.cart.push({ ...p, quantity: 1 });
        }

        this.saveCart();
        this.updateCartBadge();
        this.showToast(translations[this.lang].itemAdded || "Item added to cart!");
    }

    saveCart() {
        localStorage.setItem('cart', JSON.stringify(this.cart));
    }

    updateCartBadge() {
        const badge = document.getElementById('cartBadge');
        if (!badge) return;

        const totalItems = this.cart.reduce((sum, item) => sum + item.quantity, 0);
        badge.textContent = totalItems;

        if (totalItems > 0) {
            badge.style.display = 'flex';
            badge.classList.remove('pop');
            void badge.offsetWidth; // trigger reflow
            badge.classList.add('pop');
        } else {
            badge.style.display = 'none';
        }
    }

    showToast(msg) {
        const container = document.getElementById('toastContainer');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerHTML = `<i class="fas fa-check-circle"></i> <span>${msg}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('hide');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    toggleCartView() {
        const cartView = document.getElementById('cart-view');
        if (cartView && cartView.classList.contains('active')) {
            this.goHome();
            return;
        }

        document.querySelectorAll('.view').forEach(v => {
            v.classList.remove('active');
            v.style.display = 'none';
        });

        if (cartView) {
            cartView.style.display = 'block';
            setTimeout(() => cartView.classList.add('active'), 50);
            this.renderCartItems();
        }
    }

    renderCartItems() {
        const container = document.getElementById('cartItemsContainer');
        const subtotalEl = document.getElementById('cartSubtotal');
        const totalEl = document.getElementById('cartTotal');

        if (!container) return;
        container.innerHTML = '';

        if (this.cart.length === 0) {
            const emptyMsg = translations[this.lang].cartEmpty || "Your cart is empty.";
            container.innerHTML = `<h2 class="no-products" style="color: var(--text-muted); text-align: center; padding: 40px;">${emptyMsg}</h2>`;
            if (subtotalEl) subtotalEl.textContent = "$0.00";
            if (totalEl) totalEl.textContent = "$0.00";
            return;
        }

        let subtotal = 0;

        this.cart.forEach((item, index) => {
            const priceVal = parseFloat(item.price.replace(/[^0-9.-]+/g, ""));
            subtotal += priceVal * item.quantity;

            const div = document.createElement('div');
            div.className = 'cart-item';
            div.innerHTML = `
                <img src="${item.imageURL || item.image || ''}" alt="${item.name}">
                <div class="item-info">
                    <h4>${item.name}</h4>
                    <p>${item.price}</p>
                </div>
                <div class="quantity-controls">
                    <div class="qty-selector">
                        <button class="qty-btn" onclick="app.updateCartQty(${index}, -1)">-</button>
                        <input type="text" class="qty-input" value="${item.quantity}" readonly>
                        <button class="qty-btn" onclick="app.updateCartQty(${index}, 1)">+</button>
                    </div>
                    <button class="remove-btn" onclick="app.removeFromCart(${index})">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });

        const formattedTotal = "$" + subtotal.toFixed(2);
        if (subtotalEl) subtotalEl.textContent = formattedTotal;
        if (totalEl) totalEl.textContent = formattedTotal;
    }

    updateCartQty(index, change) {
        if (this.cart[index]) {
            this.cart[index].quantity += change;
            if (this.cart[index].quantity <= 0) {
                this.cart.splice(index, 1);
            }
            this.saveCart();
            this.updateCartBadge();
            this.renderCartItems();
        }
    }

    removeFromCart(index) {
        if (this.cart[index]) {
            this.cart.splice(index, 1);
            this.saveCart();
            this.updateCartBadge();
            this.renderCartItems();
        }
    }

    openMenu() { document.getElementById('sideMenu').classList.add('open'); document.getElementById('menuOverlay').classList.add('active'); document.body.style.overflow = 'hidden'; }
    closeMenu() { document.getElementById('sideMenu').classList.remove('open'); document.getElementById('menuOverlay').classList.remove('active'); document.body.style.overflow = ''; }

    toggleLanguage() {
        this.lang = this.lang === 'en' ? 'ar' : 'en';
        localStorage.setItem('lang', this.lang);
        document.documentElement.setAttribute('dir', this.lang === 'ar' ? 'rtl' : 'ltr');
        document.documentElement.setAttribute('lang', this.lang);
        document.getElementById('sideLangToggle').textContent = this.lang === 'en' ? 'عربي' : 'EN';
        this.applyTranslations();

        // Persistent Rendering: Force render immediately after translation finishes
        this.renderCartItems();
    }

    applyTranslations() {
        const d = translations[this.lang];
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const k = el.getAttribute('data-i18n');
            if (d[k]) { if (el.hasAttribute('data-i18n-attr')) el.setAttribute(el.getAttribute('data-i18n-attr'), d[k]); else el.textContent = d[k]; }
        });
        document.documentElement.dir = this.lang === 'ar' ? 'rtl' : 'ltr';
        this.renderProducts(document.getElementById('searchInput') ? document.getElementById('searchInput').value : '');
        this.renderAccessories(document.querySelector('.primary-filters .filter-btn.active')?.dataset.filter || 'all');
        this.renderCartItems();
    }

    handleSearch(query) {
        document.querySelectorAll('.view').forEach(v => { v.classList.remove('active'); v.style.display = 'none'; });
        const hv = document.getElementById('home-view');
        if (hv) { hv.style.display = 'block'; setTimeout(() => hv.classList.add('active'), 50); }
        window.history.pushState({}, '', window.location.pathname);
        this.renderProducts(query);
        this.renderAccessories(document.querySelector('.primary-filters .filter-btn.active')?.dataset.filter || 'all');
    }

    showProduct(id) {
        const p = this.findProduct(id);
        if (!p) return;
        document.getElementById('modalImg').src = p.imageURL || p.image || '';
        document.getElementById('modalTitle').textContent = p.name;
        document.getElementById('modalPrice').textContent = p.price;
        const sg = document.getElementById('modalSpecs');
        if (sg) { sg.innerHTML = ''; const sp = { Brand: p.brand, Category: p.category, Tier: p.tier, Type: p.type }; for (const [k, v] of Object.entries(sp)) { sg.innerHTML += `<div class="spec-row" style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border-color);"><span style="color:var(--text-muted);">${k}</span><span style="font-weight:600;">${v}</span></div>`; } }

        // Add to cart button in modal
        const modalBtn = document.querySelector('#productModal .btn-primary');
        if (modalBtn) modalBtn.onclick = (e) => this.addToCart(e, id);

        document.getElementById('productModal').classList.add('active');
    }

    closeModal() { document.getElementById('productModal').classList.remove('active'); }

    goHome() {
        document.querySelectorAll('.view').forEach(v => { v.classList.remove('active'); v.style.display = 'none'; });
        const hv = document.getElementById('home-view');
        if (hv) { hv.style.display = 'block'; setTimeout(() => hv.classList.add('active'), 50); }
        window.history.pushState({}, '', window.location.pathname);
    }

    goToSection(sid) { if (document.getElementById('home-view').style.display === 'none') this.goHome(); else document.getElementById(sid)?.scrollIntoView({ behavior: 'smooth' }); }

    compareProduct(event, id) {
        event.stopPropagation(); event.preventDefault();
        const i = this.comparedProducts.indexOf(id);
        if (i > -1) this.comparedProducts.splice(i, 1);
        else { if (this.comparedProducts.length >= 2) { alert(this.lang === 'en' ? "You can only compare 2 products." : "يمكنك مقارنة منتجين فقط."); return; } this.comparedProducts.push(id); }
        this.renderProducts(document.getElementById('searchInput') ? document.getElementById('searchInput').value : '');
        this.renderAccessories(document.querySelector('.primary-filters .filter-btn.active')?.dataset.filter || 'all');
        this.updateCompareDrawer();
    }

    updateCompareDrawer() {
        const dr = document.getElementById('compareDrawer'), ic = document.getElementById('compareDrawerItems'), cb = document.getElementById('compareNowBtn');
        if (!dr || !ic) return; ic.innerHTML = '';
        if (this.comparedProducts.length > 0) { dr.classList.add('show'); this.comparedProducts.forEach(id => { const p = this.findProduct(id); if (p) ic.innerHTML += `<div class="drawer-item"><img src="${p.imageURL || p.image || ''}" alt="${p.name}"><div class="drawer-item-title">${p.name}</div></div>`; }); if (cb) cb.disabled = this.comparedProducts.length < 2; }
        else dr.classList.remove('show');
    }

    clearComparison() { this.comparedProducts = []; this.renderProducts(document.getElementById('searchInput') ? document.getElementById('searchInput').value : ''); this.renderAccessories(document.querySelector('.primary-filters .filter-btn.active')?.dataset.filter || 'all'); this.updateCompareDrawer(); }
    goToCompare() { alert("Navigating to comparison view..."); }
}

const app = new StoreApp();
window.app = app;

// ──────────────────────────────────────────────
// FIRESTORE REAL-TIME RENDERING (The Fetch Fix)
// ──────────────────────────────────────────────
onSnapshot(collection(db, "products"), (snapshot) => {
    // 1. Rebuild the master data array from Firestore
    MASTER_PRODUCTS = [];
    snapshot.forEach((docSnap) => {
        MASTER_PRODUCTS.push({ id: docSnap.id, ...docSnap.data() });
    });
    console.log("Firestore sync complete. Products loaded:", MASTER_PRODUCTS.length);

    // 2. Render the main "All Products" grid using createProductCard for consistency
    const productsContainer = document.getElementById("products-container");
    if (productsContainer) {
        productsContainer.innerHTML = "";
        MASTER_PRODUCTS.forEach(product => {
            productsContainer.appendChild(app.createProductCard(product));
        });
    }

    // 3. Re-render all other grids that depend on MASTER_PRODUCTS
    if (window.app) {
        app.renderProducts(document.getElementById('searchInput') ? document.getElementById('searchInput').value : '');
        app.renderAccessories(document.querySelector('.primary-filters .filter-btn.active')?.dataset.filter || 'all');
        // Critical: If user is on a category page, re-render it now that data is loaded
        if (app.currentCategory && app.currentCategory !== 'all') {
            app.renderCategoryGrid(app.currentCategory, app.currentBrand || 'All', app.currentSubFilter || 'all');
        }
        app.initScrollAnimations();
    }
}, (error) => {
    console.error("Error fetching realtime data:", error);
});


// ──────────────────────────────────────────────
// SIMPLIFIED FIRESTORE ADDITION (The Upload Freeze Fix)
// ──────────────────────────────────────────────
document.getElementById('add-product-btn')?.addEventListener('click', async (e) => {
    e.preventDefault(); // Prevent default behavior

    const name = document.getElementById('adminProductName').value.trim();
    const priceRaw = document.getElementById('adminProductPrice').value.trim();
    const category = document.getElementById('adminProductCategory').value;
    const brand = document.getElementById('adminProductBrand').value.trim();
    const imageURL = document.getElementById('adminProductImage').value.trim();

    if (!name || !priceRaw || !category || !brand || !imageURL) {
        alert(app.lang === 'en' ? "Please fill in all fields." : "يرجى تعبئة جميع الحقول.");
        return;
    }

    const btn = document.getElementById('add-product-btn');
    const originalText = btn.textContent;
    btn.textContent = app.lang === 'en' ? 'Saving...' : 'جاري الحفظ...';
    btn.disabled = true;

    try {
        const price = "$" + parseFloat(priceRaw).toFixed(2);

        const newProduct = {
            name,
            price,
            category,
            brand,
            imageURL,
            tier: "Standard",
            type: category.charAt(0).toUpperCase() + category.slice(1)
        };

        console.log("Submitting new product to Firestore:", newProduct);
        const docRef = await addDoc(collection(db, "products"), newProduct);
        console.log("Product added successfully with ID:", docRef.id);

        app.showToast(app.lang === 'en' ? "Product added to database!" : "تمت إضافة المنتج بنجاح!");

        // Reset the form inputs
        document.getElementById('adminProductName').value = '';
        document.getElementById('adminProductPrice').value = '';
        document.getElementById('adminProductBrand').value = '';
        document.getElementById('adminProductImage').value = '';

        // Close the dropdown automatically upon successful submission
        const formContainer = document.getElementById('adminFormContainer');
        if (formContainer) {
            formContainer.style.display = 'none';
        }
        app.closeMenu();

    } catch (error) {
        console.error("Error adding product to Firestore:", error);
        alert("Error saving product: " + error.message);
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
});

// Strict Navbar Event Listener
document.querySelectorAll(".category-tab").forEach(button => {
    button.addEventListener("click", (e) => {
        // Remove active class from all buttons and add to the clicked one
        document.querySelectorAll(".category-tab").forEach(b => b.classList.remove("active"));
        e.target.classList.add("active");
        
        const selectedCategory = e.target.getAttribute("data-cat").toLowerCase().trim();
        const cards = document.querySelectorAll(".product-card");
        
        cards.forEach(card => {
            const cardCat = card.getAttribute("data-category");
            if (selectedCategory === "all" || cardCat === selectedCategory) {
                card.style.display = "block"; // Show
            } else {
                card.style.display = "none"; // Hide
            }
        });
    });
});
