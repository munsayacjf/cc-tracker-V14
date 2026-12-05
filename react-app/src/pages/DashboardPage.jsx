import { useState } from 'react';
import DashboardHeader from '../components/dashboard/DashboardHeader.jsx';
import DashboardAnalytics from '../components/dashboard/DashboardAnalytics.jsx';
import DueThisMonth from '../components/dashboard/DueThisMonth.jsx';
import UpcomingPayments from '../components/dashboard/UpcomingPayments.jsx';
import StatementCyclePurchases from '../components/dashboard/StatementCyclePurchases.jsx';
import CalendarSection from '../components/dashboard/CalendarSection.jsx';

export default function DashboardPage(){
 const [selectedCard,setSelectedCard]=useState('all');
 const [selectedDate,setSelectedDate]=useState(new Date());
 return <main className="app"><DashboardHeader/><DashboardAnalytics/><DueThisMonth selectedCard={selectedCard}/><UpcomingPayments selectedCard={selectedCard}/><CalendarSection selectedCard={selectedCard} setSelectedCard={setSelectedCard} selectedDate={selectedDate} setSelectedDate={setSelectedDate}/><StatementCyclePurchases selectedCard={selectedCard} selectedDate={selectedDate}/></main>;
}
