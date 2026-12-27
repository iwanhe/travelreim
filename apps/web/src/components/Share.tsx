import { categories, Category, Expense } from '@/lib/api';
import { rupiah, total } from '@/lib/format';

/** Spending per category, drawn as sheets of a three-part receipt book. */
export function Share({ expenses }: { expenses: Expense[] }) {
  const parts = (Object.keys(categories) as Category[]).map(key => ({ key, sum: total(expenses.filter(e => e.category === key)) }));
  return (
    <dl className="share">
      {parts.map(({ key, sum }) => (
        <div key={key} data-category={key} style={{ flexGrow: sum }} className={sum ? '' : 'none'}>
          <dt>{categories[key]}</dt><dd>{rupiah(sum)}</dd>
        </div>
      ))}
    </dl>
  );
}
