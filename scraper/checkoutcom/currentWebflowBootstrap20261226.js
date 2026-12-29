const assetBase = 'https://cdn.prod.website-files.com/64db80a5e88c6b1723ff760b/js/checkout-x-flow-ninja-rebrand.'
export const previousWebflowBootstrap = assetBase + 'db09e325.8a4ad76c992620e1.js'
const previousIntegrity = 'sha384-WWhbpAVRbdtJHgEzpF9WXEM7g3LsomPVUAtOSuFjEy5rCA6y7mierU7Cn0P+X+vY'

export function currentWebflowBootstrap(attributes) {
 if (attributes.src !== previousWebflowBootstrap || attributes.integrity !== previousIntegrity) return attributes
 return {
  ...attributes,
  src: assetBase + 'a4774f2f.69b29d5027405896.js',
  integrity: 'sha384-QWdgDPv1YfLltq2F6RfAjNAc7pi0zP6qszdQpuCuhbNYUXJ7VaQazMZAAhUzGHee',
 }
}
