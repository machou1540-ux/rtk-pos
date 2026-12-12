import initSqlJs from 'sql.js';
const SQL = await initSqlJs();
const db = new SQL.Database();
db.run('CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT)');
db.run("INSERT INTO t (name) VALUES ('a'),('b'),('c')");

// Pattern A: getAsObject(params) then getAsObject() no-arg loop
const stmtA = db.prepare('SELECT * FROM t');
let row = stmtA.getAsObject([]);
const rowsA = [];
while (row) {
  rowsA.push(row);
  row = stmtA.getAsObject();
}
stmtA.free();
console.log('PATTERN A count:', rowsA.length, JSON.stringify(rowsA));

// Pattern B: getAsObject(params) every iteration (original bug)
const stmtB = db.prepare('SELECT * FROM t');
let rowB = stmtB.getAsObject([]);
const rowsB = [];
let safety = 0;
while (rowB && safety < 5) {
  rowsB.push(rowB);
  rowB = stmtB.getAsObject([]);
  safety++;
}
stmtB.free();
console.log('PATTERN B count:', rowsB.length, JSON.stringify(rowsB));
