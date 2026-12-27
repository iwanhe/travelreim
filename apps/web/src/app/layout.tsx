import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'TRAVELREIM', description: 'Travel Expense & Reimbursement' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}
