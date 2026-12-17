/** The project's song as a File (with its length in seconds), or null. */
export async function takeAttachedAudio(raw, files) {
  const a = raw?.assetManifest?.assets?.find((x) => x.id === "audio:programmer" && x.packaged), bytes = a && files?.get(a.packaged);
  return bytes ? audioFile(new File([bytes], a.name || "song.m4a", { type: a.type || "audio/mp4" })) : null;
}
export async function audioFile(file) {
  const url = URL.createObjectURL(file), el = new Audio(); el.preload = "auto";
  await new Promise((res) => { el.onloadedmetadata = el.onerror = res; el.src = url; setTimeout(res, 8000); });
  return { file, url, el, name: file.name, duration: Number.isFinite(el.duration) ? el.duration : 0 };
}
