import { LegalPage } from '@/components/legal-page';
export const metadata = { title: "Refund & Cancellation Policy" };
const sections = [["Requests", "Contact us with your enrolment and payment reference to request cancellation or a refund. Do not send card details or passwords."], ["Subscriptions", "Cancellation and renewal conditions depend on the plan disclosed at purchase. Request cancellation before the next renewal and obtain confirmation."], ["Refund assessment", "Requests are assessed against disclosed purchase terms, service delivery and applicable consumer law. Report duplicate or erroneous charges promptly. Nothing in this policy limits statutory rights."]] as const;
export default function Page(){return <LegalPage title={metadata.title} sections={sections}/>;}
