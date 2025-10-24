import React, {
  useEffect,
  useReducer,
  useRef,
  useMemo,
  useCallback,
  memo,
  useState,
} from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import Login from "./Login.jsx";

/* ===== globals ===== */
const firebaseConfig =
  typeof __firebase_config !== "undefined" ? __firebase_config : {};
const initialAuthToken =
  typeof __initial_auth_token !== "undefined" ? __initial_auth_token : null;

/* ===== helpers ===== */
const ROWS_PER_PAGE_MIN = 2;
const ROWS_PER_PAGE_MAX = 20;
const DEFAULT_ROWS = 2;

const DOC_TITLES = {
  TAX_INVOICE: "ใบกำกับภาษี / ใบส่งสินค้า / ใบแจ้งหนี้",
  RECEIPT: "ใบเสร็จรับเงิน",
  QUOTATION: "ใบเสนอราคา",
};
const DOC_SUB = {
  TAX_INVOICE: "COPY TAX INVOICE / DELIVERY ORDER / INVOICE",
  RECEIPT: "RECEIPT",
  QUOTATION: "QUOTATION",
};
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const money = (n) =>
  Number.isFinite(n)
    ? n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
    : "0.00";

/* ===== initial data ===== */
const baseCompany = {
  logo: "/logo.png",
  name_th: "บริษัท ซอดแจ้ง จำกัด (สำนักงานใหญ่)",
  address_th:
    "เลขที่ 36/29 ถนนไทยรามัญ แขวงสามวาตะวันตก เขตคลองสามวา กรุงเทพมหานคร 10510 โทร 0850005009",
  taxId: "0105557113648",
  phone: "0850005009",
  email: "SordJaengCo@example.com",
};

const newPage = (no = 1) => ({
  pageNumber: no,
  docType: "TAX_INVOICE",
  rowsPerPage: DEFAULT_ROWS, // เริ่มต้น 2 แถว
  client: {
    name: "",
    address: "",
    taxId: "",
    branchType: "HQ",
    docNumber: "",
    docDate: "",
  },
  // เริ่มด้วย 2 แถวว่าง
  items: [
    { id: 1, code: "", description: "", quantity: "", unit: "", price: "" },
    { id: 2, code: "", description: "", quantity: "", unit: "", price: "" },
  ],
  discount: "0",
  vatRate: "7",
  notes: [
    "1. ใบเสร็จรับเงินฉบับนี้จะสมบูรณ์ต้องมีลายเซ็นของผู้มีอำนาจลงนามหรือผู้รับมอบอำนาจ",
    "2. และเช็คผ่านธนาคารเรียบร้อย",
  ],
});

/* ===== reducer ===== */
const ACTIONS = {
  INIT_FB: "INIT_FB",
  UPDATE_COMPANY: "UPDATE_COMPANY",
  UPDATE_LOGO: "UPDATE_LOGO",
  ADD_PAGE: "ADD_PAGE",
  REMOVE_LAST_PAGE: "REMOVE_LAST_PAGE",
  UPDATE_PAGE_FIELD: "UPDATE_PAGE_FIELD",
  UPDATE_ITEM: "UPDATE_ITEM",
  ADD_ITEM: "ADD_ITEM",
  REMOVE_ITEM: "REMOVE_ITEM",
  ADD_TABLE_ROW: "ADD_TABLE_ROW",
  REMOVE_TABLE_ROW: "REMOVE_TABLE_ROW",
};
const initialState = {
  firebase: { db: null, auth: null, userId: null, isAuthReady: false },
  company: { ...baseCompany },
  pages: [newPage(1)],
};

function reducer(state, action) {
  switch (action.type) {
    case ACTIONS.INIT_FB:
      return { ...state, firebase: { ...action.payload } };

    case ACTIONS.UPDATE_COMPANY:
      return { ...state, company: { ...state.company, ...action.payload } };
    case ACTIONS.UPDATE_LOGO:
      return { ...state, company: { ...state.company, logo: action.payload } };

    case ACTIONS.ADD_PAGE: {
      const n = state.pages.length + 1;
      return { ...state, pages: [...state.pages, newPage(n)] };
    }
    case ACTIONS.REMOVE_LAST_PAGE: {
      if (state.pages.length <= 1) return state;
      const pages = state.pages.slice(0, -1);
      pages.forEach((p, i) => (p.pageNumber = i + 1));
      return { ...state, pages };
    }

    case ACTIONS.UPDATE_PAGE_FIELD: {
      const { index, field, value } = action;
      const pages = state.pages.map((p, i) =>
        i === index ? { ...p, [field]: value } : p
      );
      return { ...state, pages };
    }

    case ACTIONS.UPDATE_ITEM: {
      const { index, id, field, value } = action;
      const pages = state.pages.map((p, i) => {
        if (i !== index) return p;
        const items = p.items.map((it) =>
          it.id === id ? { ...it, [field]: value } : it
        );
        return { ...p, items };
      });
      return { ...state, pages };
    }

    case ACTIONS.ADD_ITEM: {
      const { index } = action;
      const pages = state.pages.map((p, i) => {
        if (i !== index) return p;
        const nextId = p.items.length
          ? Math.max(...p.items.map((x) => x.id)) + 1
          : 1;
        const next = {
          ...p,
          items: [
            ...p.items,
            {
              id: nextId,
              code: "",
              description: "",
              quantity: "",
              unit: "",
              price: "",
            },
          ],
        };
        if (next.items.length > next.rowsPerPage)
          next.rowsPerPage = Math.min(next.items.length, ROWS_PER_PAGE_MAX);
        return next;
      });
      return { ...state, pages };
    }

    case ACTIONS.REMOVE_ITEM: {
      const { index, id } = action;
      const pages = state.pages.map((p, i) =>
        i === index ? { ...p, items: p.items.filter((it) => it.id !== id) } : p
      );
      return { ...state, pages };
    }

    case ACTIONS.ADD_TABLE_ROW: {
      const { index } = action;
      const pages = state.pages.map((p, i) => {
        if (i !== index) return p;
        const rowsPerPage = Math.min(
          (p.rowsPerPage || DEFAULT_ROWS) + 1,
          ROWS_PER_PAGE_MAX
        );
        return { ...p, rowsPerPage };
      });
      return { ...state, pages };
    }
    case ACTIONS.REMOVE_TABLE_ROW: {
      const { index } = action;
      const pages = state.pages.map((p, i) => {
        if (i !== index) return p;
        let rowsPerPage = Math.max(
          (p.rowsPerPage || DEFAULT_ROWS) - 1,
          ROWS_PER_PAGE_MIN
        );
        if (p.items.length > rowsPerPage) {
          // ถ้าแถวจริงเกิน ให้ตัดรายการจริงจากท้าย
          return { ...p, rowsPerPage, items: p.items.slice(0, rowsPerPage) };
        }
        return { ...p, rowsPerPage };
      });
      return { ...state, pages };
    }

    default:
      return state;
  }
}

/* ===== input cells (draft -> commit เพื่อพิมพ์ไหลลื่น) ===== */
function useDraft(value) {
  const [draft, setDraft] = useState(value ?? "");
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(value ?? "");
  }, [value, focused]);
  return { draft, setDraft, focused, setFocused };
}

const TextCell = memo(function TextCell({
  value,
  onCommit,
  className = "",
  ...props
}) {
  const { draft, setDraft, focused, setFocused } = useDraft(value);
  const commit = useCallback(() => onCommit(draft), [onCommit, draft]);
  return (
    <input
      {...props}
      className={className}
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Tab") commit();
      }}
    />
  );
});

const NumberCell = memo(function NumberCell({
  value,
  onCommit,
  className = "",
  align = "text-right",
}) {
  const { draft, setDraft, focused, setFocused } = useDraft(value);
  const commit = useCallback(() => onCommit(draft), [onCommit, draft]);
  return (
    <input
      inputMode="decimal"
      className={`${className} ${align}`}
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Tab") commit();
      }}
    />
  );
});

/* ===== Row ===== */
const Row = memo(function Row({ it, rowNo, onField, onRemove }) {
  const blank = it.__blank;
  return (
    <tr className="align-top hover:bg-indigo-50/50 h-8">
      <td className="border border-indigo-200 p-1 text-center">{rowNo}</td>

      <td className="border border-indigo-200 p-0">
        {blank ? (
          <span />
        ) : (
          <TextCell
            className="w-full text-center border-none focus:outline-none bg-transparent"
            value={it.code}
            onCommit={(v) => onField("code", v)}
          />
        )}
      </td>

      <td className="border border-indigo-200 p-0">
        {blank ? (
          <span />
        ) : (
          <TextCell
            className="w-full text-left border-none focus:outline-none bg-transparent"
            value={it.description}
            onCommit={(v) => onField("description", v)}
          />
        )}
      </td>

      <td className="border border-indigo-200 p-0">
        {blank ? (
          <span />
        ) : (
          <NumberCell
            className="w-full border-none focus:outline-none bg-transparent text-center"
            align="text-center"
            value={it.quantity}
            onCommit={(v) => onField("quantity", v)}
          />
        )}
      </td>

      <td className="border border-indigo-200 p-0">
        {blank ? (
          <span />
        ) : (
          <TextCell
            className="w-full text-center border-none focus:outline-none bg-transparent"
            value={it.unit}
            onCommit={(v) => onField("unit", v)}
          />
        )}
      </td>

      <td className="border border-indigo-200 p-0">
        {blank ? (
          <span />
        ) : (
          <NumberCell
            className="w-full border-none focus:outline-none bg-transparent"
            value={it.price}
            onCommit={(v) => onField("price", v)}
          />
        )}
      </td>

      <td className="border border-indigo-200 p-1 text-right bg-indigo-50 font-mono font-semibold">
        {blank ? "" : money(num(it.quantity) * num(it.price))}
      </td>

      <td className="border border-indigo-200 p-1 text-center print:hidden">
        <button
          onClick={onRemove}
          className="text-red-500 hover:text-red-700 font-bold text-lg p-1 rounded-full hover:bg-red-50"
          title={blank ? "ลบช่องว่าง" : "ลบรายการ"}
        >
          &times;
        </button>
      </td>
    </tr>
  );
});

/* ===== App (มี Login gate) ===== */
export default function App() {
  const [isAuthed, setIsAuthed] = useState(
    () => localStorage.getItem("sj_auth") === "ok"
  );

  const [state, dispatch] = useReducer(reducer, initialState);
  const logoInputRef = useRef(null);

  // Firebase (optional; เฉพาะถ้าคอนฟิกไว้)
  useEffect(() => {
    if (!firebaseConfig || !firebaseConfig.projectId) return;
    try {
      const app = initializeApp(firebaseConfig);
      const auth = getAuth(app);
      const db = getFirestore(app);
      const unsub = onAuthStateChanged(auth, async (user) => {
        let uid = user?.uid;
        if (!uid) {
          try {
            if (initialAuthToken)
              uid = (await signInWithCustomToken(auth, initialAuthToken)).user
                .uid;
            else uid = (await signInAnonymously(auth)).user.uid;
          } catch {
            uid = crypto.randomUUID();
          }
        }
        dispatch({
          type: ACTIONS.INIT_FB,
          payload: { db, auth, userId: uid, isAuthReady: true },
        });
      });
      return () => unsub();
    } catch {}
  }, []);

  // ยังไม่ผ่านรหัส → แสดงหน้า Login
  if (!isAuthed) {
    return <Login onSuccess={() => setIsAuthed(true)} />;
  }

  /* header company */
  const HeaderCompany = () => (
    <header className="flex justify-between items-start mb-6 border-b-4 border-indigo-500/20 pb-4">
      <div className="flex items-start w-full">
        <div
          className="w-24 h-24 bg-gray-50 border-2 border-indigo-400 rounded-lg mr-4 flex-shrink-0 shadow-md overflow-hidden cursor-pointer"
          onClick={() => logoInputRef.current?.click()}
          title="อัปโหลดโลโก้"
        >
          {state.company.logo && (
            <img
              src={state.company.logo}
              alt="logo"
              className="w-full h-full object-contain"
            />
          )}
        </div>
        <input
          ref={logoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const r = new FileReader();
            r.onloadend = () =>
              dispatch({ type: ACTIONS.UPDATE_LOGO, payload: r.result });
            r.readAsDataURL(f);
          }}
        />
        <div className="text-xs space-y-2 w-full">
          <textarea
            rows={1}
            className="w-full text-2xl font-extrabold text-indigo-800 border-b border-dashed border-indigo-300 focus:outline-none bg-transparent resize-none leading-tight"
            value={state.company.name_th}
            onChange={(e) =>
              dispatch({
                type: ACTIONS.UPDATE_COMPANY,
                payload: { name_th: e.target.value },
              })
            }
          />
          <div>
            <span className="font-semibold">ที่อยู่:</span>
          </div>
          <textarea
            rows={2}
            className="w-full resize-y border-b border-dashed border-indigo-300 focus:outline-none bg-transparent leading-relaxed"
            value={state.company.address_th}
            onChange={(e) =>
              dispatch({
                type: ACTIONS.UPDATE_COMPANY,
                payload: { address_th: e.target.value },
              })
            }
          />
          <div className="flex flex-wrap gap-x-6 pt-1">
            <div>
              <span className="font-semibold">เลขประจำตัวผู้เสียภาษี:</span>{" "}
              <TextCell
                className="border-b border-dashed border-indigo-300 focus:outline-none bg-transparent"
                value={state.company.taxId}
                onCommit={(v) =>
                  dispatch({
                    type: ACTIONS.UPDATE_COMPANY,
                    payload: { taxId: v },
                  })
                }
              />
            </div>
            <div>
              <span className="font-semibold">โทร:</span>{" "}
              <TextCell
                className="border-b border-dashed border-indigo-300 focus:outline-none bg-transparent"
                value={state.company.phone}
                onCommit={(v) =>
                  dispatch({
                    type: ACTIONS.UPDATE_COMPANY,
                    payload: { phone: v },
                  })
                }
              />
            </div>
            <div>
              <span className="font-semibold">อีเมล:</span>{" "}
              <TextCell
                className="border-b border-dashed border-indigo-300 focus:outline-none bg-transparent"
                value={state.company.email}
                onCommit={(v) =>
                  dispatch({
                    type: ACTIONS.UPDATE_COMPANY,
                    payload: { email: v },
                  })
                }
              />
            </div>
          </div>
        </div>
      </div>
    </header>
  );

  const Page = ({ page, index }) => {
    const rowsReal = useMemo(
      () =>
        page.items.map((it) => ({
          ...it,
          amount: num(it.quantity) * num(it.price),
          __blank: false,
        })),
      [page.items]
    );
    const rows = useMemo(() => {
      const blanks = Math.max(
        (page.rowsPerPage || DEFAULT_ROWS) - rowsReal.length,
        0
      );
      return [
        ...rowsReal,
        ...Array.from({ length: blanks }, (_, i) => ({
          id: `blank-${i}`,
          code: "",
          description: "",
          quantity: "",
          unit: "",
          price: "",
          amount: "",
          __blank: true,
        })),
      ].slice(0, page.rowsPerPage || DEFAULT_ROWS);
    }, [rowsReal, page.rowsPerPage]);

    const subtotal = useMemo(
      () => rowsReal.reduce((s, r) => s + r.amount, 0),
      [rowsReal]
    );
    const afterDisc = subtotal - (subtotal * num(page.discount)) / 100;
    const vat = (afterDisc * num(page.vatRate)) / 100;
    const total = afterDisc + vat;

    const onField = useCallback(
      (id, field, value) =>
        dispatch({ type: ACTIONS.UPDATE_ITEM, index, id, field, value }),
      [dispatch, index]
    );
    const removeRow = useCallback(
      (it) => {
        if (it.__blank) dispatch({ type: ACTIONS.REMOVE_TABLE_ROW, index });
        else dispatch({ type: ACTIONS.REMOVE_ITEM, index, id: it.id });
      },
      [dispatch, index]
    );

    return (
      <section className="print-page doc-container bg-white p-6 shadow-xl rounded-xl mx-auto border border-gray-200">
        <HeaderCompany />

        <div className="flex justify-end mb-4">
          <label className="text-sm mr-2 mt-1">เอกสารสำหรับ:</label>
          <select
            className="p-2 border border-indigo-300 rounded-md bg-white text-sm focus:ring-indigo-500 focus:border-indigo-500"
            value={page.docType}
            onChange={(e) =>
              dispatch({
                type: ACTIONS.UPDATE_PAGE_FIELD,
                index,
                field: "docType",
                value: e.target.value,
              })
            }
          >
            <option value="TAX_INVOICE">ใบกำกับ/ใบส่งของ/แจ้งหนี้</option>
            <option value="RECEIPT">ใบเสร็จรับเงิน</option>
            <option value="QUOTATION">ใบเสนอราคา</option>
          </select>
        </div>

        <div className="text-center mb-6">
          <h2 className="text-2xl font-extrabold p-3 bg-indigo-100/50 border-y-2 border-indigo-400 text-indigo-800 inline-block px-10 shadow-inner rounded-md">
            {DOC_TITLES[page.docType]}
            <div className="text-sm font-normal pt-1 text-indigo-600">
              {DOC_SUB[page.docType]}
            </div>
          </h2>
        </div>

        {/* client */}
        <div className="flex justify-between text-sm mb-4 border border-indigo-300/70 p-3 bg-indigo-50 rounded-lg shadow-sm">
          <div className="space-y-1 w-3/5">
            <p>
              <span className="font-bold">นามลูกค้า: </span>
              <TextCell
                className="font-bold border-b border-dashed border-indigo-300 focus:outline-none bg-transparent w-4/5"
                value={page.client.name}
                onCommit={(v) =>
                  dispatch({
                    type: ACTIONS.UPDATE_PAGE_FIELD,
                    index,
                    field: "client",
                    value: { ...page.client, name: v },
                  })
                }
              />
            </p>
            <div>
              <span className="font-bold">ที่อยู่: </span>
              <textarea
                rows={2}
                className="align-top border-b border-dashed border-indigo-300 focus:outline-none bg-transparent w-4/5 resize-y"
                value={page.client.address}
                onChange={(e) =>
                  dispatch({
                    type: ACTIONS.UPDATE_PAGE_FIELD,
                    index,
                    field: "client",
                    value: { ...page.client, address: e.target.value },
                  })
                }
              />
            </div>
            <p>
              <span className="font-bold">เลขประจำตัวผู้เสียภาษี:</span>{" "}
              <TextCell
                className="border-b border-dashed border-indigo-300 focus:outline-none bg-transparent w-40"
                value={page.client.taxId}
                onCommit={(v) =>
                  dispatch({
                    type: ACTIONS.UPDATE_PAGE_FIELD,
                    index,
                    field: "client",
                    value: { ...page.client, taxId: v },
                  })
                }
              />
              <span className="ml-3 font-bold">สำนักงาน:</span>{" "}
              <select
                className="p-0.5 border border-indigo-300 rounded-md bg-white text-xs print:hidden"
                value={page.client.branchType}
                onChange={(e) =>
                  dispatch({
                    type: ACTIONS.UPDATE_PAGE_FIELD,
                    index,
                    field: "client",
                    value: { ...page.client, branchType: e.target.value },
                  })
                }
              >
                <option value="HQ">สำนักงานใหญ่</option>
                <option value="Branch">สาขา</option>
              </select>
            </p>
          </div>
          <div className="text-right space-y-1 w-2/5">
            <p>
              <span className="font-bold">เลขที่: </span>
              <TextCell
                className="font-bold text-indigo-600 border-b border-dashed border-indigo-300 focus:outline-none bg-transparent"
                value={page.client.docNumber}
                onCommit={(v) =>
                  dispatch({
                    type: ACTIONS.UPDATE_PAGE_FIELD,
                    index,
                    field: "client",
                    value: { ...page.client, docNumber: v },
                  })
                }
              />
            </p>
            <p>
              <span className="font-bold">วันที่: </span>
              <TextCell
                className="border-b border-dashed border-indigo-300 focus:outline-none bg-transparent"
                value={page.client.docDate}
                onCommit={(v) =>
                  dispatch({
                    type: ACTIONS.UPDATE_PAGE_FIELD,
                    index,
                    field: "client",
                    value: { ...page.client, docDate: v },
                  })
                }
              />
            </p>
          </div>
        </div>

        {/* table */}
        <table className="w-full text-sm border-collapse border border-indigo-400 mb-3 rounded-lg overflow-hidden shadow-md">
          <thead>
            <tr className="bg-indigo-600 text-white text-center font-bold">
              <td className="w-8 border-r border-indigo-400 p-1">ลำดับ</td>
              <td className="w-24 border-r border-indigo-400 p-1">รหัส</td>
              <td className="border-r border-indigo-400 p-1">รายละเอียด</td>
              <td className="w-16 border-r border-indigo-400 p-1">จำนวน</td>
              <td className="w-16 border-r border-indigo-400 p-1">หน่วย</td>
              <td className="w-24 border-r border-indigo-400 p-1">ราคา/หน่วย</td>
              <td className="w-28 border-r border-indigo-400 p-1">จำนวนเงิน</td>
              <td className="w-10 p-1 text-center print:hidden">ลบ</td>
            </tr>
          </thead>
          <tbody>
            {rows.map((it, i) => (
              <Row
                key={it.id}
                it={it}
                rowNo={i + 1}
                onField={(field, value) => onField(it.id, field, value)}
                onRemove={() => removeRow(it)}
              />
            ))}
          </tbody>
        </table>

        {/* controls */}
        <div className="print:hidden flex flex-wrap items-center gap-2 mb-4">
          <button
            className="px-3 py-1 bg-slate-200 hover:bg-slate-300 rounded"
            onClick={() => dispatch({ type: ACTIONS.REMOVE_TABLE_ROW, index })}
          >
            − ตาราง
          </button>
          <span className="text-sm text-gray-600">
            แถวรวม/หน้า: {page.rowsPerPage} (จริง {page.items.length})
          </span>
          <button
            className="px-3 py-1 bg-slate-200 hover:bg-slate-300 rounded"
            onClick={() => dispatch({ type: ACTIONS.ADD_TABLE_ROW, index })}
          >
            + ตาราง
          </button>

          <span className="mx-2">|</span>

          <button
            className="px-3 py-1 bg-green-600 text-white rounded"
            onClick={() => dispatch({ type: ACTIONS.ADD_ITEM, index })}
          >
            + แถวรายการ
          </button>
          <button
            className="px-3 py-1 bg-red-500 text-white rounded"
            onClick={() => {
              const last = page.items[page.items.length - 1];
              if (last)
                dispatch({ type: ACTIONS.REMOVE_ITEM, index, id: last.id });
            }}
            disabled={page.items.length === 0}
          >
            ลบแถวรายการสุดท้าย
          </button>
        </div>

        {/* totals */}
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="border border-indigo-300/70 p-3 bg-indigo-50 rounded-lg">
            <div className="font-bold mb-1 text-gray-800">หมายเหตุ:</div>
            <ul className="text-xs space-y-1 pl-4 list-disc">
              {(page.notes || []).map((note, idx) => (
                <li key={idx}>
                  <TextCell
                    className="w-full border-b border-dashed border-indigo-300 focus:outline-none bg-transparent"
                    value={note}
                    onCommit={(v) => {
                      const notes = [...(page.notes || [])];
                      notes[idx] = v;
                      dispatch({
                        type: ACTIONS.UPDATE_PAGE_FIELD,
                        index,
                        field: "notes",
                        value: notes,
                      });
                    }}
                  />
                </li>
              ))}
            </ul>
          </div>
          <div className="border border-indigo-400 p-3 rounded-lg shadow-md">
            <div className="grid grid-cols-2 gap-y-2 text-right">
              <div className="font-semibold text-left text-gray-700">
                รวมยอดเงิน (TOTAL AMOUNT)
              </div>
              <div className="border-b border-dashed border-indigo-300 font-mono">
                {money(subtotal)}
              </div>

              <div className="font-semibold text-left text-gray-700">
                หัก ส่วนลด (DISCOUNT)
              </div>
              <div className="flex justify-end items-center border-b border-dashed border-indigo-300">
                <NumberCell
                  className="w-12 text-center border border-indigo-300 focus:outline-none bg-transparent rounded-md print:hidden"
                  align="text-center"
                  value={page.discount}
                  onCommit={(v) =>
                    dispatch({
                      type: ACTIONS.UPDATE_PAGE_FIELD,
                      index,
                      field: "discount",
                      value: v,
                    })
                  }
                />
                <span className="mr-2">%</span>
                <span className="font-mono text-red-600 font-semibold">
                  {money((subtotal * num(page.discount)) / 100)}
                </span>
              </div>

              <div className="font-semibold text-left text-gray-800 pt-1">
                มูลค่าสินค้าหักส่วนลด (TOTAL AMOUNT AFTER DISCOUNT)
              </div>
              <div className="border-b-2 border-indigo-600 font-mono font-bold pt-1">
                {money(afterDisc)}
              </div>

              <div className="font-semibold text-left text-gray-700">
                ภาษีมูลค่าเพิ่ม ({num(page.vatRate)}%)
              </div>
              <div className="border-b border-dashed border-indigo-300 font-mono">
                {money(vat)}
              </div>

              <div className="font-bold text-left text-lg text-indigo-700">
                ยอดเงินสุทธิ (GRAND TOTAL)
              </div>
              <div className="bg-indigo-50 p-2 font-mono text-xl font-bold border-2 border-indigo-600 rounded-md">
                {money(total)}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 flex flex-col items-center">
      <div className="max-w-5xl w-full mb-6 p-6 bg-white shadow-2xl rounded-xl print:hidden border-t-4 border-indigo-600">
        <h2 className="text-3xl font-extrabold mb-2 text-gray-900">
          SORD JAENG DOCUMENT
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.print()}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-5 rounded-lg shadow-lg"
          >
            พิมพ์ / บันทึก PDF
          </button>

          <button
            onClick={() => {
              localStorage.removeItem("sj_auth");
              location.reload();
            }}
            className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold py-2 px-4 rounded-lg"
          >
            ออกจากระบบ
          </button>

          <div className="ml-auto flex gap-2">
            <button
              onClick={() => dispatch({ type: ACTIONS.ADD_PAGE })}
              className="bg-green-600 hover:bg-green-700 text-white font-semibold py-2 px-4 rounded-lg"
            >
              + เพิ่มหน้า
            </button>
            <button
              onClick={() => dispatch({ type: ACTIONS.REMOVE_LAST_PAGE })}
              className="bg-red-500 hover:bg-red-600 text-white font-semibold py-2 px-4 rounded-lg"
              disabled={false}
            >
              − ลบหน้าสุดท้าย
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl w-full">
        {state.pages.map((p, i) => (
          <div key={`page-${i}`} className="print-slice">
            <Page page={p} index={i} />
            <div className="page-sep print:hidden h-8" />
          </div>
        ))}
      </div>
    </div>
  );
}
