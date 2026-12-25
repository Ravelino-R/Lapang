const akar = import.meta.env.BASE_URL.replace(/\/?$/, '/');
export const url = (p = '') => akar + p;
