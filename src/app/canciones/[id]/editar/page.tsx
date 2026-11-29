import { EditorCancion } from "@/components/canciones/EditorCancion";

export default async function EditarCancionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditorCancion id={id} />;
}
