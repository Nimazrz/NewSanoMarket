document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#logout-btn').forEach((logoutBtn) => {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (window.SanoRuntime?.logoutUser) {
        window.SanoRuntime.logoutUser('./index.html');
      } else {
        window.location.href = './index.html';
      }
    });
  });
});