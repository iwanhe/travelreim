export type Category = 'TRANSPORT' | 'HOTEL' | 'LOCAL_TRANSPORT' | 'MEAL' | 'LAUNDRY' | 'FUEL';
export type TravelType = 'WITHOUT_BREAKFAST' | 'WITH_BREAKFAST';
export type Profile = { name: string; employeeNo: string | null; position: string | null; department: string | null; costCenter: string | null; approverName: string | null };
export type Status = 'DRAFT' | 'SUBMITTED' | 'PAID';
export type Receipt = { id: string; originalName: string };
export type Expense = { id: string; category: Category; expenseDate: string; merchant: string | null; description: string; amount: string; quantity: string | null; receipts: Receipt[] };
/** Amounts after the daily caps, calculated by the API. */
export type Claim = { spent: number; total: number; categories: { category: Category; spent: number; amount: number; over: { date: string; amount: number }[] }[] };
export type Trip = { id: string; travelNo: string; destination: string; purpose: string; startDate: string; endDate: string; status: Status;
  origin: string | null; startTime: string | null; endTime: string | null; travelType: TravelType | null; requestNo: string | null; mealCap: string | null; laundryCap: string | null; claim: Claim; notice: string | null; notes: string | null; expenses: Expense[] };

// In the order of the claim form.
export const categories: Record<Category, string> = {
  TRANSPORT: 'Pesawat, kereta, travel', HOTEL: 'Hotel', LOCAL_TRANSPORT: 'Ke/dari bandara, stasiun', MEAL: 'Makan', LAUNDRY: 'Laundry', FUEL: 'BBM',
};
/** What the quantity means. For meals and laundry it raises the daily cap. */
export const quantities: Partial<Record<Category, string>> = { HOTEL: 'Jumlah malam', MEAL: 'Jumlah hari (opsional)', LAUNDRY: 'Untuk berapa hari (opsional)', FUEL: 'Jumlah liter (opsional)' };
export const statuses: Record<Status, string> = { DRAFT: 'Draft', SUBMITTED: 'Diajukan', PAID: 'Dibayar' };

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const messages: Record<number, string> = {
  400: 'Data belum lengkap atau formatnya salah. Periksa lagi isiannya.',
  401: 'Email atau password salah.',
  404: 'Data tidak ditemukan. Mungkin sudah dihapus.',
  413: 'Foto terlalu besar. Batasnya 8 MB per foto.',
  429: 'Terlalu banyak percobaan. Tunggu satu menit, lalu coba lagi.',
};

export async function api<T = void>(method: string, path: string, body?: object | FormData): Promise<T> {
  const isForm = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: isForm ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Server tidak terjangkau. Periksa koneksi internet, lalu coba lagi.');
  }
  if (response.status === 401 && path !== '/auth/login') window.location.replace('/login');
  if (!response.ok) throw new ApiError(response.status, messages[response.status] ?? 'Server sedang bermasalah. Coba lagi sebentar lagi.');
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const errorText = (error: unknown) => (error instanceof ApiError ? error.message : 'Terjadi kesalahan. Coba lagi.');

export const receiptUrl = (id: string, thumb = false) => `/api/receipts/${id}/file${thumb ? '?thumb=1' : ''}`;

// Phone photos often exceed the 8 MB limit; 2400 px stays sharp on a printed A4 page.
export async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 2_000_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return (await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88))) ?? file;
  } catch {
    return file; // The server gives the final verdict on files the browser cannot decode.
  }
}
