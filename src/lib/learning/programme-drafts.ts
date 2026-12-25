export function specialSlug(value:unknown) {
  return typeof value==='string'&&value.length<=64&&/^special-[a-z0-9]+(-[a-z0-9]+)*$/.test(value)?value:null;
}
export function draftName(value:unknown) {
  return typeof value==='string'&&value.trim().length>=1&&value.trim().length<=100?value.trim():null;
}
