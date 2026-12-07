export default function PivotToggle({ checked, onChange }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-3 border-2 border-ink bg-white px-3 py-2 transition-colors duration-200 hover:bg-butter">
      <input
        type="checkbox"
        name="pivot"
        role="switch"
        className="size-5 accent-cobalt"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="label">Open to Changing Jobs</span>
    </label>
  );
}

// Suggested pivots first, then every other role we have data for.
export function targetOptions(role, roles) {
  const others = roles.filter((r) => r.id !== role.id);
  return others.sort((a, b) => Number(role.pivots.includes(b.id)) - Number(role.pivots.includes(a.id)));
}
