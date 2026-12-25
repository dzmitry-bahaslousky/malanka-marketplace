export const search = (q) => fetch(`/api/books?q=${encodeURIComponent(q)}`).then((r) => r.json());
export const reserve = (bookId) =>
  fetch("/api/reservations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookId }) });
