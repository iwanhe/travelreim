import { categories, Category, Claim } from '@/lib/api';
import { rupiah } from '@/lib/format';

/** The claim per category, coloured like the sheets of a receipt book. */
export function Share({ claim }: { claim: Claim }) {
  const parts = (Object.keys(categories) as Category[]).map(key => claim.categories.find(c => c.category === key)!).filter(c => c.amount);
  if (!parts.length) return null;
  return (
    <dl className="share">
      {parts.map(({ category, amount }) => (
        <div key={category} data-category={category} style={{ flexGrow: amount }}>
          <dt>{categories[category]}</dt><dd>{rupiah(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
