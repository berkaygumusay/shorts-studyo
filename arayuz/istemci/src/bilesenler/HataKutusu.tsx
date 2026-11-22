export function HataKutusu({ ileti }: { ileti: string }) {
  return (
    <p className="hata-kutusu" role="alert">
      {ileti}
    </p>
  );
}
