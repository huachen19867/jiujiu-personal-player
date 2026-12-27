const portable = typeof document !== 'undefined' && !!document.getElementById('portable-player');

export const enhanced = portable && location.origin === 'http://127.0.0.1:18724';
export const asset = (path: string) => portable ? './public' + path : path;
