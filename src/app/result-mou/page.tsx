import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

interface AgreementRow {
  id: string;
  agreement_no: string;
  full_name: string;
  address: string;
  phone: string;
  investment_amount: string | number;
  ktp_url: string;
  signature_url: string;
  status: string;
  created_at: Date;
  updated_at: Date;
}

function formatRupiah(value: string | number): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isNaN(num) ? 0 : num);
}

function formatDate(value: Date): string {
  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusBadgeClass(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized === "SIGNED") return "bg-emerald-100 text-emerald-700";
  if (normalized === "PENDING") return "bg-amber-100 text-amber-700";
  return "bg-slate-100 text-slate-700";
}

async function getAgreements(): Promise<AgreementRow[]> {
  try {
    const rows = await db.$queryRaw<AgreementRow[]>`
      SELECT
        id,
        agreement_no,
        full_name,
        address,
        phone,
        investment_amount,
        ktp_url,
        signature_url,
        status,
        created_at,
        updated_at
      FROM investment_agreements
      ORDER BY created_at DESC
    `;
    return rows;
  } catch {
    return [];
  }
}

export default async function ResultMouPage() {
  const agreements = await getAgreements();
  console.log("Jumlah data:", agreements.length);
console.log(agreements);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 py-10 px-4">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 text-center">
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">
            Data Perjanjian Investasi (MOU)
          </h1>
          <p className="mt-2 text-sm md:text-base text-slate-500">
            Daftar seluruh perjanjian investasi yang telah tersimpan
          </p>
        </div>

        {agreements.length === 0 ? (
          <div className="rounded-2xl bg-white shadow-xl shadow-slate-200/60 p-10 text-center">
            <p className="text-sm text-slate-500">
              Belum ada data perjanjian investasi
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {agreements.map((agreement) => (
              <div
                key={agreement.id}
                className="rounded-2xl bg-white shadow-xl shadow-slate-200/60 overflow-hidden"
              >
                <div className="flex flex-col gap-4 px-6 py-5 md:flex-row md:items-center md:justify-between md:px-8">
                  <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
                    <div>
                      <p className="text-xs text-slate-400">Nomor MOU</p>
                      <p className="text-sm font-semibold text-slate-800">
                        {agreement.agreement_no}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Nama</p>
                      <p className="text-sm font-semibold text-slate-800">
                        {agreement.full_name}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Nominal</p>
                      <p className="text-sm font-semibold text-slate-800">
                        {formatRupiah(agreement.investment_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Tanggal</p>
                      <p className="text-sm font-semibold text-slate-800">
                        {formatDate(agreement.created_at)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(
                      agreement.status
                    )}`}
                  >
                    {agreement.status}
                  </span>
                </div>

             <details className="border-t border-slate-100">
  <summary className="cursor-pointer select-none list-none px-6 py-3 text-sm font-medium text-indigo-600 hover:bg-slate-50 md:px-8">
    Detail
  </summary>

  <div className="grid grid-cols-1 gap-6 px-6 pb-6 pt-2 md:grid-cols-2 md:px-8">
    <div className="space-y-3 text-sm">
      <div>
        <p className="text-xs text-slate-400">Alamat</p>
        <p className="font-medium text-slate-800">
          {agreement.address}
        </p>
      </div>

      <div>
        <p className="text-xs text-slate-400">No HP</p>
        <p className="font-medium text-slate-800">
          {agreement.phone}
        </p>
      </div>

      <div>
        <p className="text-xs text-slate-400">Diperbarui</p>
        <p className="font-medium text-slate-800">
          {formatDate(agreement.updated_at)}
        </p>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-4">
      <div>
        <p className="mb-1.5 text-xs text-slate-400">KTP</p>
        <img
          src={agreement.ktp_url}
          alt={`KTP ${agreement.full_name}`}
          className="w-full rounded-lg border border-slate-200 object-cover"
        />
      </div>

      <div>
        <p className="mb-1.5 text-xs text-slate-400">Tanda Tangan</p>
        <img
          src={agreement.signature_url}
          alt={`Tanda tangan ${agreement.full_name}`}
          className="w-full rounded-lg border border-slate-200 bg-white object-contain"
        />
      </div>
    </div>
  </div>
</details>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}