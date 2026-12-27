import { Link } from 'react-router-dom';

export function DashboardOverview() {
  return <div className="container-x py-8"><h1>Dashboard</h1><p>Your saved searches and activity.</p><Link to="/search" className="link">Search now</Link></div>;
}
export function FavouritesPage() {
  return <div className="container-x py-8"><h1>Saved favourites</h1></div>;
}
export function SearchHistoryPage() {
  return <div className="container-x py-8"><h1>Search history</h1></div>;
}
export function SettingsPage() {
  return <div className="container-x py-8"><h1>Account settings</h1></div>;
}
