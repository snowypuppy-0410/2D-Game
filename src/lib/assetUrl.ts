/** 生成兼容本地开发与 GitHub Pages 子目录部署的 public 资源地址。 */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`
}
