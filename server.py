#!/usr/bin/env python3
import os, io, re, sys, json, gzip, signal, sqlite3, subprocess, urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import pymupdf
import numpy as np

signal.signal(signal.SIGHUP, signal.SIG_IGN)

PORT = int(os.environ.get("PORT", "3000"))
APP_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(APP_DIR, "public")
LIB_DIR = os.path.join(APP_DIR, "library_pdfs")
STORE_DIR = os.path.join(APP_DIR, "data_store")
DB_PATH = os.path.join(STORE_DIR, "cfa_knowledge.db")
STATE_FILE = os.path.join(STORE_DIR, "user_progress.json")

os.makedirs(STORE_DIR, exist_ok=True)

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".pdf": "application/pdf",
    ".ics": "text/calendar; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".cypher": "text/plain; charset=utf-8",
    ".ipynb": "application/x-ipynb+json; charset=utf-8",
}
COMPRESSIBLE = {".html", ".css", ".js", ".json", ".webmanifest", ".svg", ".ics", ".csv", ".cypher", ".ipynb"}

# Cache document id -> filename lookup & lazy OCR instance
DOC_MAP = {}
def refresh_doc_map():
    global DOC_MAP
    if os.path.exists(DB_PATH):
        conn = sqlite3.connect(DB_PATH)
        for did, fname in conn.execute("SELECT id, filename FROM documents"):
            DOC_MAP[did] = os.path.join(LIB_DIR, fname)
        conn.close()

refresh_doc_map()
_ocr_engine = None

def get_ocr_engine():
    global _ocr_engine
    if _ocr_engine is None:
        from rapidocr_onnxruntime import RapidOCR
        _ocr_engine = RapidOCR()
    return _ocr_engine

class DualStackServer(ThreadingHTTPServer):
    allow_reuse_address = True
    address_family = __import__("socket").AF_INET6
    def server_bind(self):
        import socket
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()

class CFAHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def send_json(self, payload, status=200):
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        accept_enc = self.headers.get("Accept-Encoding", "")
        if "gzip" in accept_enc and len(raw) > 512:
            raw = gzip.compress(raw, compresslevel=5)
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)
        else:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        pathname = urllib.parse.unquote(parsed.path)
        qs = urllib.parse.parse_qs(parsed.query)

        if pathname == "/api/health":
            conn = sqlite3.connect(DB_PATH)
            nodes = conn.execute("SELECT COUNT(*) FROM kg_nodes").fetchone()[0]
            edges = conn.execute("SELECT COUNT(*) FROM kg_edges").fetchone()[0]
            ocr_cnt = conn.execute("SELECT COUNT(*) FROM ocr_pages").fetchone()[0]
            conn.close()
            return self.send_json({
                "ok": True,
                "hasQ1000": os.path.exists(os.path.join(PUBLIC_DIR, "data", "q1000.json")),
                "hasMocks": os.path.exists(os.path.join(PUBLIC_DIR, "data", "mocks.json")),
                "hasSched": os.path.exists(os.path.join(PUBLIC_DIR, "data", "schedule.json")),
                "kgNodes": nodes,
                "kgEdges": edges,
                "indexedPages": ocr_cnt,
                "totalDocs": len(DOC_MAP),
            })

        if pathname == "/api/state":
            if os.path.exists(STATE_FILE):
                try:
                    return self.send_json(json.load(open(STATE_FILE, encoding="utf-8")))
                except Exception:
                    return self.send_json({})
            return self.send_json({})

        # Render any courseware / mindmap / textbook / EOC PDF page as crisp PNG on demand!
        if pathname == "/api/pdf/page":
            doc_id = (qs.get("doc") or [""])[0]
            page_no = max(1, int((qs.get("page") or ["1"])[0]))
            dpi = min(200, max(90, int((qs.get("dpi") or ["135"])[0])))
            pdf_path = DOC_MAP.get(doc_id)
            if not pdf_path or not os.path.exists(pdf_path):
                return self.send_json({"error": "Document not found"}, 404)
            doc = pymupdf.open(pdf_path)
            p_idx = min(max(0, page_no - 1), len(doc) - 1)
            pix = doc[p_idx].get_pixmap(dpi=dpi, alpha=False)
            img_bytes = pix.tobytes("jpeg", jpg_quality=86)
            doc.close()
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(img_bytes)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.end_headers()
            self.wfile.write(img_bytes)
            return

        # Live On-Demand Slide/Page Text & OCR Extractor (caches permanently into SQLite + FTS5!)
        if pathname == "/api/pdf/ocr":
            doc_id = (qs.get("doc") or [""])[0]
            page_no = max(1, int((qs.get("page") or ["1"])[0]))
            pdf_path = DOC_MAP.get(doc_id)
            if not pdf_path or not os.path.exists(pdf_path):
                return self.send_json({"error": "Document not found"}, 404)
            conn = sqlite3.connect(DB_PATH)
            row = conn.execute("SELECT text_content, ocr_source FROM ocr_pages WHERE doc_id=? AND page_no=?", (doc_id, page_no)).fetchone()
            if row and row[0]:
                conn.close()
                return self.send_json({"docId": doc_id, "page": page_no, "text": row[0], "source": row[1], "cached": True})

            doc = pymupdf.open(pdf_path)
            p_idx = min(max(0, page_no - 1), len(doc) - 1)
            txt = doc[p_idx].get_text("text", sort=True).strip()
            src = "vector_pdf"
            if len(txt) < 35:
                pix = doc[p_idx].get_pixmap(dpi=130)
                arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
                if pix.n == 4:
                    arr = arr[:, :, :3]
                res, _ = get_ocr_engine()(arr)
                txt = "\n".join(r[1] for r in (res or []))
                src = "live_rapidocr"
            doc.close()

            d_meta = conn.execute("SELECT subject_code, title_en FROM documents WHERE id=?", (doc_id,)).fetchone()
            scode = d_meta[0] if d_meta else "all"
            dtitle = d_meta[1] if d_meta else doc_id
            conn.execute("INSERT OR REPLACE INTO ocr_pages VALUES (?,?,?,?,?)", (doc_id, page_no, scode, txt, src))
            if txt.strip():
                conn.execute("INSERT INTO search_fts VALUES (?,?,?,?,?)", (f"page:{doc_id}:{page_no}", "CoursePage", scode, f"{dtitle} — Page {page_no}", txt))
            conn.commit()
            conn.close()
            return self.send_json({"docId": doc_id, "page": page_no, "text": txt, "source": src, "cached": False})

        # SQLite FTS5 Cross-Entity Full-Text Search
        if pathname == "/api/search":
            raw_q = (qs.get("q") or [""])[0].strip()
            etype = (qs.get("type") or ["all"])[0]
            if not raw_q:
                return self.send_json({"results": []})
            # Sanitize FTS5 query tokens
            tokens = [re.sub(r'[^\w\u4e00-\u9fff]+', '', t) for t in raw_q.split()]
            tokens = [t for t in tokens if t]
            if not tokens:
                return self.send_json({"results": []})
            fts_q = " AND ".join(f'"{t}"*' for t in tokens)
            conn = sqlite3.connect(DB_PATH)
            try:
                sql = """
                    SELECT entity_id, entity_type, subject_code, title,
                           snippet(search_fts, 4, '[[', ']]', ' … ', 28) as snip
                    FROM search_fts
                    WHERE search_fts MATCH ?
                """
                params = [fts_q]
                if etype != "all":
                    sql += " AND entity_type = ?"
                    params.append(etype)
                sql += " ORDER BY rank LIMIT 45"
                rows = conn.execute(sql, params).fetchall()
            except Exception:
                rows = conn.execute(
                    "SELECT entity_id, entity_type, subject_code, title, substr(body, 1, 200) FROM search_fts WHERE title LIKE ? OR body LIKE ? LIMIT 40",
                    (f"%{raw_q}%", f"%{raw_q}%")
                ).fetchall()
            conn.close()
            return self.send_json({
                "results": [
                    {"id": r[0], "type": r[1], "subjectCode": r[2], "title": r[3], "snippet": r[4]}
                    for r in rows
                ]
            })

        # Property Graph Subgraph API (for Interactive Force-Directed Graph Canvas!)
        if pathname == "/api/graph":
            scode = (qs.get("subject") or ["fi"])[0]
            conn = sqlite3.connect(DB_PATH)
            nodes = []
            node_ids = set()

            if scode == "overview":
                n_rows = conn.execute("SELECT id, node_type, subject_code, label_en, label_zh, meta_json FROM kg_nodes WHERE node_type IN ('Exam','Subject')").fetchall()
                for r in n_rows:
                    nodes.append({"id": r[0], "type": r[1], "subject": r[2], "labelEn": r[3], "labelZh": r[4], "meta": json.loads(r[5] or "{}")})
                    node_ids.add(r[0])
                m_rows = conn.execute("SELECT id, node_type, subject_code, label_en, label_zh, meta_json FROM kg_nodes WHERE node_type='Module'").fetchall()
                for r in m_rows:
                    nodes.append({"id": r[0], "type": r[1], "subject": r[2], "labelEn": r[3], "labelZh": r[4], "meta": json.loads(r[5] or "{}")})
                    node_ids.add(r[0])
            else:
                # Subject + all its Modules + Courseware Docs + Top Connected Terms + Linked Questions
                base_rows = conn.execute(
                    "SELECT id, node_type, subject_code, label_en, label_zh, meta_json FROM kg_nodes WHERE subject_code=? AND node_type IN ('Subject','Module','Document')",
                    (scode,)
                ).fetchall()
                for r in base_rows:
                    nodes.append({"id": r[0], "type": r[1], "subject": r[2], "labelEn": r[3], "labelZh": r[4], "meta": json.loads(r[5] or "{}")})
                    node_ids.add(r[0])

                # Top 28 terms in this subject (prioritizing terms linked to questions)
                t_rows = conn.execute("""
                    SELECT n.id, n.node_type, n.subject_code, n.label_en, n.label_zh, n.meta_json,
                           (SELECT COUNT(*) FROM kg_edges e WHERE e.source_id = n.id AND e.relation='TESTED_IN') as qcnt
                    FROM kg_nodes n
                    WHERE n.subject_code=? AND n.node_type='Term'
                    ORDER BY qcnt DESC LIMIT 28
                """, (scode,)).fetchall()
                for r in t_rows:
                    nodes.append({"id": r[0], "type": r[1], "subject": r[2], "labelEn": r[3], "labelZh": r[4], "meta": json.loads(r[5] or "{}")})
                    node_ids.add(r[0])

                # Sample up to 22 Questions connected via TESTED_IN to these terms
                if node_ids:
                    placeholders = ",".join("?" for _ in node_ids)
                    q_edges = conn.execute(
                        f"SELECT DISTINCT target_id FROM kg_edges WHERE source_id IN ({placeholders}) AND relation='TESTED_IN' LIMIT 22",
                        list(node_ids)
                    ).fetchall()
                    q_ids = [x[0] for x in q_edges]
                    if q_ids:
                        qp = ",".join("?" for _ in q_ids)
                        for r in conn.execute(f"SELECT id, node_type, subject_code, label_en, label_zh, meta_json FROM kg_nodes WHERE id IN ({qp})", q_ids):
                            nodes.append({"id": r[0], "type": r[1], "subject": r[2], "labelEn": r[3], "labelZh": r[4], "meta": json.loads(r[5] or "{}")})
                            node_ids.add(r[0])

            edges = []
            if node_ids:
                ph = ",".join("?" for _ in node_ids)
                id_list = list(node_ids)
                for s_id, t_id, rel in conn.execute(
                    f"SELECT source_id, target_id, relation FROM kg_edges WHERE source_id IN ({ph}) AND target_id IN ({ph})",
                    id_list + id_list
                ):
                    edges.append({"source": s_id, "target": t_id, "relation": rel})

            conn.close()
            return self.send_json({"nodes": nodes, "edges": edges})

        # Term Neighborhood Lookup (Questions & Exact Slide/Textbook Pages connected to a specific Term!)
        if pathname == "/api/term-links":
            vid = (qs.get("id") or [""])[0]
            tid = f"term:{vid}" if not vid.startswith("term:") else vid
            conn = sqlite3.connect(DB_PATH)
            q_rows = conn.execute("""
                SELECT q.id, q.source, q.subject_code, q.q_num, substr(q.stem_text, 1, 140)
                FROM kg_edges e
                JOIN questions q ON ('q:' || q.id) = e.target_id
                WHERE e.source_id = ? AND e.relation = 'TESTED_IN'
                LIMIT 6
            """, (tid,)).fetchall()
            s_rows = conn.execute("""
                SELECT n.meta_json, COALESCE(d.title_en, n.label_en), d.subject_code
                FROM kg_edges e
                JOIN kg_nodes n ON n.id = e.target_id
                LEFT JOIN documents d ON d.id = json_extract(n.meta_json, '$.docId')
                WHERE e.source_id = ? AND e.relation = 'EXPLAINED_ON_PAGE'
                LIMIT 6
            """, (tid,)).fetchall()
            conn.close()
            slides = []
            for mjson, dtitle, scode in s_rows:
                m = json.loads(mjson or "{}")
                if m.get("docId"):
                    slides.append({"docId": m["docId"], "page": m.get("page", 1), "title": dtitle, "subjectCode": scode or "quant"})
            return self.send_json({
                "questions": [
                    {"id": r[0], "source": r[1], "subjectCode": r[2], "num": r[3], "preview": r[4]}
                    for r in q_rows
                ],
                "slides": slides,
            })

        if pathname == "/":
            pathname = "/index.html"

        safe_path = os.path.normpath(os.path.join(PUBLIC_DIR, pathname.lstrip("/")))
        if not safe_path.startswith(PUBLIC_DIR) or not os.path.isfile(safe_path):
            self.send_response(404)
            self.end_headers()
            self.wfile.write(b"Not Found")
            return

        ext = os.path.splitext(safe_path)[1].lower()
        ctype = MIME_TYPES.get(ext, "application/octet-stream")
        accept_enc = self.headers.get("Accept-Encoding", "")
        with open(safe_path, "rb") as f:
            data = f.read()

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        if ext in {".ics", ".csv", ".cypher", ".ipynb"} or "download=1" in parsed.query:
            self.send_header("Content-Disposition", f'attachment; filename="{os.path.basename(safe_path)}"')
        if pathname.startswith("/solutions/"):
            self.send_header("Cache-Control", "public, max-age=604800, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")

        if ext in COMPRESSIBLE and "gzip" in accept_enc and len(data) > 512:
            gz = gzip.compress(data, compresslevel=5)
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Length", str(len(gz)))
            self.end_headers()
            self.wfile.write(gz)
        else:
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        pathname = urllib.parse.unquote(parsed.path)
        length = min(int(self.headers.get("Content-Length", "0")), 30 * 1024 * 1024)
        body = self.rfile.read(length).decode("utf-8", errors="replace") if length > 0 else "{}"

        if pathname == "/api/state":
            try:
                json.loads(body)
                with open(STATE_FILE, "w", encoding="utf-8") as f:
                    f.write(body)
                return self.send_json({"saved": True})
            except Exception:
                return self.send_json({"error": "Invalid JSON"}, 400)

        # Read-Only SQL Query Workbench
        if pathname == "/api/sql":
            try:
                req = json.loads(body)
                sql = (req.get("sql") or "").strip()
                if not re.match(r'^(SELECT|WITH|PRAGMA\s+table_info)\b', sql, re.I) or re.search(r'\b(INSERT|UPDATE|DELETE|DROP|ALTER|ATTACH|CREATE)\b', sql, re.I):
                    return self.send_json({"error": "Only read-only SELECT / WITH queries are permitted."}, 400)
                conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
                cur = conn.cursor()
                cur.execute(sql)
                cols = [d[0] for d in (cur.description or [])]
                rows = [list(r) for r in cur.fetchmany(200)]
                conn.close()
                return self.send_json({"columns": cols, "rows": rows, "count": len(rows)})
            except Exception as e:
                return self.send_json({"error": str(e)}, 400)

        # One-Click Sync of Colab GPU OCR Pack from Google Drive (`cfa_ocr_pack.json`)
        if pathname == "/api/sync-colab":
            try:
                res = subprocess.check_output(
                    ["gdrive", "readonly", "search", "--name-contains", "cfa_ocr_pack.json", "--json"],
                    timeout=20
                ).decode()
                items = json.loads(res)
                if not items:
                    return self.send_json({
                        "synced": False,
                        "message": "cfa_ocr_pack.json not found in Google Drive yet. Open the Colab GPU Notebook in your CFA_level1 folder and click Runtime -> Run all first!"
                    })
                fid = items[0]["id"]
                tmp_pack = "/tmp/cfa_ocr_pack.json"
                if os.path.exists(tmp_pack):
                    os.remove(tmp_pack)
                subprocess.run(["gdrive", "readonly", "download", fid, "--out", tmp_pack], check=True, timeout=60)
                pack = json.load(open(tmp_pack, encoding="utf-8"))
                conn = sqlite3.connect(DB_PATH)
                cur = conn.cursor()
                imported = 0
                for p in pack:
                    txt = (p.get("text") or "").strip()
                    if not txt:
                        continue
                    dkey = p.get("docKey", "colab_doc")
                    pno = int(p.get("pageNo", 1))
                    sc = p.get("subjectCode", "all")
                    ch = p.get("chapter", dkey)
                    cur.execute("INSERT OR REPLACE INTO ocr_pages VALUES (?,?,?,?,?)", (dkey, pno, sc, txt, "colab_gpu"))
                    cur.execute("INSERT INTO search_fts VALUES (?,?,?,?,?)", (f"colab:{dkey}:{pno}", "CoursePage", sc, f"{dkey} — p.{pno} ({ch})", txt))
                    imported += 1
                conn.commit()
                conn.close()
                return self.send_json({"synced": True, "importedPages": imported, "message": f"Successfully imported {imported} GPU-OCR'd pages into SQLite FTS5!"})
            except Exception as e:
                return self.send_json({"synced": False, "message": str(e)}, 500)

        return self.send_json({"error": "Unknown endpoint"}, 404)

if __name__ == "__main__":
    srv = DualStackServer(("::", PORT), CFAHandler)
    print(f"CFA Level I Knowledge Graph & CBT Server listening on http://localhost:{PORT}", flush=True)
    srv.serve_forever()
