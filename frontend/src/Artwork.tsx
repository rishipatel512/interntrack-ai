// Decorative artwork for the four summary cards.
export function Illustration({ name }: { name: string }) {
  return (
    <svg className="art" viewBox="0 0 110 90" fill="none" stroke="currentColor"
      strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <ellipse cx="56" cy="78" rx="37" ry="5" fill="currentColor" opacity=".1" stroke="none" />
      <path d="M14 21v8m-4-4h8m74 30v6m-3-3h6" opacity=".55" />
      <circle cx="91" cy="16" r="2.5" opacity=".45" />
      {name === 'Total roles' && <g transform="rotate(-9 54 51)">
        <path d="M21 64V27q0-5 5-5h19l7 8h29q5 0 5 5v30" fill="#98baff" />
        <rect x="30" y="30" width="46" height="35" rx="4" fill="white" transform="rotate(15 53 47)" />
        <path d="M21 65l-1-19q0-5 5-5h59q5 0 4 5l-5 21q-1 5-7 5H28q-6 0-7-7Z" fill="#cbdcff" />
        <path d="M32 53h16" />
      </g>}
      {name === 'Saved' && <g transform="rotate(13 55 45)">
        <path d="M29 71V25q0-6 6-6h29q6 0 6 6v46L50 58Z" fill="#e7ddff" />
        <path d="M40 73V19q0-6 6-6h29q6 0 6 6v54L61 60Z" fill="#c9b6ff" />
        <path d="M61 26l4 8 9 1-7 7 2 9-8-5-9 5 2-9-6-7 9-1Z" fill="white" strokeWidth="1.8" />
      </g>}
      {name === 'Applied' && <>
        <path d="M12 60c-6 24 34 9 20-1-10-7-19 23 15 12" strokeDasharray="3 5" />
        <path d="M16 38 87 13 66 73 48 51Z" fill="#b2ebdb" />
        <path d="M48 51 87 13 37 47l3 18Z" fill="white" />
        <path d="m40 65 15-6-7-8Z" fill="#76d4bb" />
      </>}
      {name === 'Interview' && <>
        <path d="M70 37a19 19 0 0 1 14 32l3 9-14-5H59a18 18 0 0 1-2-36Z" fill="#ffd090" />
        <path d="M43 16a25 23 0 0 0-18 40l-4 12 16-7h15a24 23 0 0 0 0-45Z" fill="#ffe5bf" />
        {[35, 47, 59].map(x => <circle key={x} cx={x} cy="39" r="3" stroke="none" fill="currentColor" />)}
      </>}
    </svg>
  )
}

export function CompanyMark({ company }: { company: string }) {
  return <span className="mark" aria-hidden="true">
    {company === 'Microsoft' ? (
      <svg viewBox="0 0 22 22">
        <path fill="#f25022" d="M0 0h10v10H0z" /><path fill="#7fba00" d="M12 0h10v10H12z" />
        <path fill="#00a4ef" d="M0 12h10v10H0z" /><path fill="#ffb900" d="M12 12h10v10H12z" />
      </svg>
    ) : company === 'Amazon' ? (
      <svg viewBox="0 0 32 32">
        <text x="6" y="22" fontFamily="Georgia" fontWeight="bold" fontSize="31">a</text>
        <path d="M2 23Q14 35 29 23Q14 29 2 23M23 23q9-5 6 5l-1-5Z" fill="#ff9900" />
      </svg>
    ) : company === 'NVIDIA' ? (
      <svg viewBox="0 0 32 24" fill="#76b900">
        <path d="M13 0h19v24H13z" />
        <path d="M13 4Q5 5 0 12q5 9 13 9v-3q-6-1-9-6 4-5 9-5v2q-4 0-6 4 2 4 6 4v-3l-2-2 2-1Z" />
        <path fill="white" d="M13 4q9-1 17 7l-5 4q-6-7-12-6v2q4 0 6 4l-4 3-2-4v3l2 2q5-2 8-6l6 4q-7 6-16 4v-3l2 2q5-1 10-6Q20 6 13 7Z" />
      </svg>
    ) : company.slice(0, 1)}
  </span>
}
