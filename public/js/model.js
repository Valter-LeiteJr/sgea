/* MODEL – cache local do estado; os dados reais ficam no banco SQLite (server.js) */
(function () {
  const S = (window.SGEA = window.SGEA || {});
  S.model = { events: [], users: [], enrollments: [], registrants: [], state: { user: null, attempts: 0, lockedUntil: 0, nextId: 200 } };
})();
