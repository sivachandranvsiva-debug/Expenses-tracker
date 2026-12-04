export class ExpenseDatabase {
  constructor() { this.db = null; }

  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("PaisaExpenseTracker", 2);
      request.onupgradeneeded = event => {
        const db = event.target.result;
        const stores = {
          transactions: [["date","date"],["type","type"],["categoryId","categoryId"],["accountId","accountId"]],
          categories: [["type","type"]],
          accounts: [["type","type"]],
          budgets: [["month","month"],["categoryId","categoryId"]],
          recurringTransactions: [["nextDate","nextDate"]],
          savingsGoals: [["targetDate","targetDate"]],
          settings: []
        };
        Object.entries(stores).forEach(([name, indexes]) => {
          const store = db.objectStoreNames.contains(name)
            ? event.target.transaction.objectStore(name)
            : db.createObjectStore(name, { keyPath: "id" });
          indexes.forEach(([nameKey,key]) => {
            if (!store.indexNames.contains(nameKey)) store.createIndex(nameKey, key, { unique:false });
          });
        });
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = event => {
        this.db = event.target.result;
        this.db.onversionchange = () => this.db.close();
        resolve(this.db);
      };
      request.onblocked = () => reject(new Error("Database upgrade is blocked by another open tab."));
    });
  }

  async seedDefaults() {
    await this.open();
    const categories = await this.all("categories");
    if (!categories.length) {
      const income = ["Salary","Business","Freelance","Investments","Gifts","Other income"];
      const expenses = ["Food","Groceries","Transportation","Housing","Electricity","Water","Internet","Healthcare","Education","Shopping","Entertainment","Travel","Subscriptions","Personal care","Other expenses"];
      const rows = [
        ...income.map((name,i) => ({id:`cat-income-${i}`,name,type:"income",icon:"↙",color:"#16a085",deleted:false})),
        ...expenses.map((name,i) => ({id:`cat-expense-${i}`,name,type:"expense",icon:"↗",color:["#ef6d72","#f6a84b","#6c63d9","#4a90e2","#9b72cf","#18a58b"][i%6],deleted:false}))
      ];
      await Promise.all(rows.map(row => this.put("categories",row)));
    }
    const accounts = await this.all("accounts");
    if (!accounts.length) {
      await this.put("accounts",{id:"account-cash",name:"Cash",type:"Cash",openingBalanceMinor:0,currency:"INR",color:"#16a085",deleted:false,createdAt:Date.now()});
    }
    const settings = await this.all("settings");
    if (!settings.length) await this.put("settings",{id:"preferences",currency:"INR",dateFormat:"DD/MM/YYYY",theme:"light",defaultAccount:"account-cash",budgetLimitMinor:null});
  }

  transaction(storeNames, mode, operation) {
    return this.open().then(db => new Promise((resolve,reject) => {
      const tx = db.transaction(storeNames, mode);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
      operation(tx);
    }));
  }

  all(storeName) {
    return this.open().then(db => new Promise((resolve,reject) => {
      const request = db.transaction(storeName,"readonly").objectStore(storeName).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    }));
  }

  get(storeName,id) {
    return this.open().then(db => new Promise((resolve,reject) => {
      const request = db.transaction(storeName,"readonly").objectStore(storeName).get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }));
  }

  put(storeName,value) {
    return this.open().then(db => new Promise((resolve,reject) => {
      const tx = db.transaction(storeName,"readwrite");
      const request = tx.objectStore(storeName).put(value);
      let key;
      request.onsuccess = () => { key=request.result; };
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => resolve(key);
      tx.onerror = () => reject(tx.error || request.error);
      tx.onabort = () => reject(tx.error || new Error("Write transaction aborted."));
    }));
  }

  delete(storeName,id) {
    return this.open().then(db => new Promise((resolve,reject) => {
      const tx = db.transaction(storeName,"readwrite");
      const request = tx.objectStore(storeName).delete(id);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || request.error);
      tx.onabort = () => reject(tx.error || new Error("Delete transaction aborted."));
    }));
  }
}
