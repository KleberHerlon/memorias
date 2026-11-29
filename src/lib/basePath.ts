/**
 * Resolve o prefixo base ativo da aplicação conforme o ambiente de hospedagem
 * (subpath `/memorias/` no GitHub Pages ou raiz `/` no Cloudflare / dev local).
 */
export function getAppBasePath(): string {
  if (typeof window !== 'undefined') {
    const { pathname } = window.location
    if (pathname === '/memorias' || pathname.startsWith('/memorias/')) {
      return '/memorias/'
    }
  }
  const configured = import.meta.env.BASE_URL || '/'
  return configured.endsWith('/') ? configured : `${configured}/`
}
