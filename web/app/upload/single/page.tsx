import { getFarm } from "@/lib/farmRequest";
import { ChooseFarm } from "@/components/ChooseFarm";
import { farmShort } from "@/lib/farm";
import { UploadForm } from "@/components/UploadForm";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const metadata = { title: "Upload one photo" };

export default async function SingleUploadPage() {
  const farm = await getFarm();
  if (!farm) return <ChooseFarm title={metadata.title} back="/upload/single" />;
  return (
    <>
      <h1>Upload one photo</h1>
      <p className="muted">The original one-photo form (same reader, same date rule). For many photos use the queue on the Upload page. It is saved to <b>{farmShort(farm)}</b>.</p>
      <UploadForm farmLabel={farmShort(farm)} />
    </>
  );
}
