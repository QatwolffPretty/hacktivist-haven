export const rolePreviews = {
  admin: {
    label:'Admin', heading:'OPERATIONS OVERVIEW.', subtitle:'Manage learning operations, programme configuration and payment verification.', metrics:['Active students','Verified revenue','Pending payments','Upcoming classes'],
    panels:['Revenue intelligence','Needs attention','Upcoming training'],
    menus:['Overview','Users & roles','Tutors','Students & guardian links','Programmes','Classes & sessions','Payments','Memberships','Cyber Labs','Assessments','Events & CTF','Certificates','Notifications','Reports','Audit logs','Settings'],
    attention:['Payments','Students & guardian links','Assessments'],
  },
  'super-admin': {
    label:'Super Admin', heading:'SYSTEM OVERSIGHT.', subtitle:'Review authorised administrative operations, access governance and platform records.', metrics:['Administrators','Role assignments','Audit events','Pending reviews'],
    panels:['Governance activity','Governance workflows','Security review'],
    menus:['Overview','Users & roles','Audit logs','Settings','Programmes','Payments','Reports'],
    attention:['Users & roles','Audit logs','Settings'],
  },
  tutor: {
    label:'Tutor', heading:'TRAINING CONTROL.', subtitle:'Plan assigned sessions, review submissions and track your authorised learners.', metrics:['Assigned learners','Active classes','Pending reviews','Upcoming sessions'],
    panels:['Assigned sessions','Review queue','Student performance'],
    menus:['Overview','Assigned classes','Session planner','My students','Attendance','Learning resources','Lab assignments','Assessments','Student feedback','Events & CTF','My account'],
    attention:['Session planner','Attendance','Assessments'],
  },
  student: {
    label:'Student', heading:'YOUR TRAINING.', subtitle:'Your programme, learning progress and practical training record.', metrics:['Learning progress','Attendance','Lab completion','Certificates'],
    panels:['Upcoming live session','Learning activities','Training transcript'],
    menus:['Overview','My programme','Live classes','Learning resources','Cyber Lab','Assessments','Events & CTF','Attendance','Certificates','Billing','Notifications','My account'],
    attention:['My programme','Live classes','Assessments'],
  },
  guardian: {
    label:'Guardian', heading:'LEARNING OVERSIGHT.', subtitle:'Review progress, attendance and permitted records for explicitly linked children.', metrics:['Linked children','Attendance','Learning progress','Certificates'],
    panels:['Linked learner progress','Guardian workflows','Upcoming learning'],
    menus:['Overview','Linked children','Attendance','Progress','Results','Certificates','Membership & billing','Notifications','My account'],
    attention:['Linked children','Progress','Membership & billing'],
  },
} as const;
export type PreviewRole = keyof typeof rolePreviews;
export function isPreviewRole(s:string):s is PreviewRole { return Object.hasOwn(rolePreviews,s); }
export function slug(s:string){return s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}
