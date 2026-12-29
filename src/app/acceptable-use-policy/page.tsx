import { LegalPage } from '@/components/legal-page';
export const metadata = { title: "Acceptable Use Policy" };
const sections = [["Authorised environments", "Security testing is permitted only in designated training labs and explicitly authorised targets within their stated scope."], ["Prohibited conduct", "Do not attack third-party systems, access other learners’ accounts, collect real credentials, deploy harmful code outside authorised labs, harass others or disrupt services."], ["Reporting and enforcement", "Report suspected vulnerabilities or misuse privately to Hacktivist Haven. Access may be restricted for safety or investigated under applicable terms."]] as const;
export default function Page(){return <LegalPage title={metadata.title} sections={sections}/>;}
