import DashboardHeader from '../components/dashboard/DashboardHeader.jsx';
import TrackerDataNotice from '../components/dashboard/TrackerDataNotice.jsx';
import MonthlyOverview from '../components/dashboard/MonthlyOverview.jsx';
import UpcomingPayments from '../components/dashboard/UpcomingPayments.jsx';
import StatementCyclePurchases from '../components/dashboard/StatementCyclePurchases.jsx';
import CalendarSection from '../components/dashboard/CalendarSection.jsx';
export default function DashboardPage(){
 return <main className="app"><DashboardHeader/><TrackerDataNotice/><MonthlyOverview/><UpcomingPayments/><StatementCyclePurchases/><CalendarSection/></main>;
}
