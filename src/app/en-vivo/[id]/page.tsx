import { ModoEnVivo } from "@/components/setlists/ModoEnVivo";

export default async function EnVivoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ModoEnVivo id={id} />;
}
