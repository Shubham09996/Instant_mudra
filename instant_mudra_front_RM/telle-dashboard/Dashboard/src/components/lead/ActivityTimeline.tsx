import React, { useState } from "react";

export default function ActivityTimeline({ events = [] }: { events?: Array<any> }) {
  const [items, setItems] = useState(() => events.length ? events : [
    { id: 1, type: "Call", by: "RM - PUNEET", time: "2026-07-27 10:12", note: "Spoke, promised docs" },
    { id: 2, type: "SMS", by: "System", time: "2026-07-26 14:03", note: "OTP sent" },
    { id: 3, type: "Note", by: "Agent", time: "2026-07-25 09:21", note: "Customer requested callback" },
  ]);

  const addNote = (text: string) => {
    const next = { id: Date.now(), type: "Note", by: "You", time: new Date().toLocaleString(), note: text };
    setItems([next, ...items]);
  };

  return (
    <div className="bg-white border border-gray-200 rounded overflow-hidden">
      <div className="px-3 py-2 text-white text-xs font-semibold" style={{ backgroundColor: "#111827" }}>ACTIVITY TIMELINE</div>
      <div className="p-3">
        <AddNoteForm onAdd={addNote} />
        <div className="divide-y divide-gray-100 mt-3">
          {items.map(ev => (
            <div key={ev.id} className="py-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-sm font-semibold">{ev.type} · {ev.by}</div>
                  <div className="text-xs text-gray-500">{ev.time}</div>
                </div>
                <div className="text-xs text-gray-400">#{ev.id}</div>
              </div>
              <p className="mt-2 text-sm text-gray-700">{ev.note}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AddNoteForm({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  return (
    <div className="flex gap-2">
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Add quick note" className="flex-1 border border-gray-200 rounded px-3 py-2 text-sm outline-none" />
      <button onClick={() => { if (text.trim()) { onAdd(text.trim()); setText(""); } }} className="px-3 py-2 bg-blue-600 text-white rounded text-sm">Add</button>
    </div>
  );
}
