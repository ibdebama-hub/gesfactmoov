export const apiFetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const token = localStorage.getItem('token');
  if (token) {
    init.headers = {
      ...init.headers,
      'Authorization': `Bearer ${token}`
    };
  }
  const res = await fetch(input, init);
  if ((res.status === 401 || res.status === 403) && !input.toString().includes('/api/auth/login')) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.reload();
  }
  return res;
};
