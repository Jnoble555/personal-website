// Each worker gets a fresh database and is terminated after a query or deadline.
importScripts('/assets/vendor/sqljs-1.17.0/sql-wasm.js');

let database;
async function initialize() {
  const SQL = await initSqlJs({ locateFile: file => '/assets/vendor/sqljs-1.17.0/' + file });
  const response = await fetch('./sample.sqlite');
  if (!response.ok) throw new Error('Could not load the sample database.');
  database = new SQL.Database(new Uint8Array(await response.arrayBuffer()));
  database.run('PRAGMA hard_heap_limit=16777216; PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;');
  self.postMessage({ type: 'ready' });
}

self.onmessage = event => {
  let statement;
  try {
    const sql = event.data.sql.trim().replace(/;\s*$/, '');
    if (!sql || sql.length > 10000) throw new Error('Enter a query of 1 to 10,000 characters.');
    // SQLite parses the visitor query as a subquery. Writes, PRAGMAs and multiple
    // statements cannot execute in this position; query_only also protects the DB.
    const start = performance.now();
    statement = database.prepare('SELECT * FROM (' + sql + ') LIMIT 201');
    const columns = statement.getColumnNames();
    if (columns.length > 30) throw new Error('Limit the result to 30 columns.');
    const rows = [];
    let characters = 0;
    let limited = false;
    let shortened = false;
    while (statement.step()) {
      if (rows.length === 200) { limited = true; break; }
      const row = statement.get().map(value => {
        if (value instanceof Uint8Array) {
          shortened = true;
          return '[binary ' + value.length + ' bytes]';
        }
        if (typeof value === 'string' && value.length > 2000) {
          shortened = true;
          return value.slice(0, 2000) + '…';
        }
        return value;
      });
      characters += row.reduce((sum, value) => sum + String(value ?? '').length, 0);
      if (characters > 64000) { limited = true; break; }
      rows.push(row);
    }
    self.postMessage({ type: 'result', columns, rows, limited, shortened, milliseconds: performance.now() - start });
  } catch (error) {
    self.postMessage({ type: 'error', message: error.message });
  } finally {
    statement?.free();
    database?.close();
  }
};

initialize().catch(error => self.postMessage({ type: 'error', message: 'Initialization failed: ' + error.message }));
