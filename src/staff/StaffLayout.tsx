import { NavLink, Outlet } from 'react-router-dom';
import '../purchasing/Purchasing.css';
import './Staff.css';

export function StaffLayout() {
  return (
    <div className="purchases-shell">
      <div className="products-header">
        <div className="products-header__title-group">
          <h1 id="main-content" tabIndex={-1}>
            Staff &amp; Employees
          </h1>
          <p className="products-header__subtitle">
            Owner-only workspace to manage shop employees, leave records, salary payment history,
            and billing &amp; stock login accounts.
          </p>
        </div>
      </div>

      <div className="purchases-top">
        <nav className="purchases-subnav" aria-label="Staff management sections">
          <ul className="purchases-subnav__list">
            <li>
              <NavLink to="/staff" end className="purchases-subnav__link">
                Employees
              </NavLink>
            </li>
            <li>
              <NavLink to="/staff/accounts" className="purchases-subnav__link">
                Billing &amp; Stock Users
              </NavLink>
            </li>
          </ul>
        </nav>
      </div>

      <Outlet />
    </div>
  );
}
