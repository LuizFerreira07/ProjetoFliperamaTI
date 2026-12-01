export default function Logo({ grande = false }) {
    return (<div className={`logo ${grande ? 'logo-grande' : ''}`}>
      <svg className="logo-ficha" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18" fill="#D9822B"/>
        <circle cx="20" cy="20" r="12.5" fill="none" stroke="#1F2A44" strokeWidth="2.5"/>
        <rect x="14" y="17" width="12" height="6" rx="3" fill="#1F2A44"/>
      </svg>
      <div className="logo-texto">
        <span>FLIPERAMADA</span>
        <span className="logo-ti">TI · ERP</span>
      </div>
    </div>);
}

