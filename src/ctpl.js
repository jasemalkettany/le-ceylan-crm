// Default contract wording. Each template is a list of paragraphs; the English and the second language line up paragraph by paragraph.
// {{...}} fields are filled from the contract. The admin can change any wording in Admin → Contract templates.

export const CT_TYPES = ['Agent', 'Client', 'Hotel', 'Supplier', 'Driver', 'Employee'];
export const CT_LABEL = { Agent: 'Travel agent agreement', Client: 'Direct client agreement', Hotel: 'Hotel agreement', Supplier: 'Supplier agreement', Driver: 'Chauffeur service agreement', Employee: 'Employment contract' };
export const LANGS2 = { '': 'English only', ar: 'Arabic', si: 'Sinhala', ta: 'Tamil', id: 'Bahasa Indonesia', tl: 'Tagalog', ja: 'Japanese' };
export const RTL = ['ar'];

const ARAB = ['United Arab Emirates', 'Saudi Arabia', 'Kuwait', 'Qatar', 'Bahrain', 'Oman', 'Jordan', 'Lebanon', 'Iraq', 'Egypt', 'Syria', 'Palestine', 'Yemen', 'Libya', 'Tunisia', 'Algeria', 'Morocco', 'Sudan', 'Mauritania', 'Somalia', 'Djibouti', 'Comoros'];
// second language from the other party's country
export function langFor(country) {
  const c = String(country || '').trim();
  if (ARAB.includes(c) || /^UAE$|^KSA$/i.test(c)) return 'ar';
  if (c === 'Sri Lanka') return 'si';
  if (c === 'Indonesia') return 'id';
  if (c === 'Philippines') return 'tl';
  if (c === 'Japan') return 'ja';
  return '';
}

const T = {};
T.Agent = { title: { en: 'Travel Agent Agreement', ar: 'اتفاقية وكيل سفر' }, en: [
  'This agreement is made on {{date}} between {{our.name}}, {{our.address}} ("the Company"), and {{party.name}}, {{party.address}}, {{party.country}} ("the Agent").',
  '1. Purpose. The Company provides destination services (hotels, transfers, tours, guides and related services) in its destinations. The Agent books these services for its own clients.',
  '2. Rates. The Company gives the Agent net rates through its agent portal and quotations. The Agent sets its own selling price to its clients. Rates are confidential and may not be shared with other companies.',
  '3. Bookings. A booking is confirmed only when the Company sends a written confirmation or voucher. The Agent must give full and correct guest names, dates and any special requests.',
  '4. Payment. The Agent pays each invoice in {{currency}} within {{creditDays}} days of the invoice date, unless the confirmation says otherwise. {{payment}}',
  '5. Cancellations and changes. {{cancellation}} Hotel and supplier cancellation terms shown on the confirmation also apply. No-shows are charged in full.',
  '6. Responsibility. The Company is responsible for the services it confirms. It is not responsible for flights, visas, travel insurance, or events outside its control such as weather, strikes or government decisions.',
  '7. Complaints. The Agent must report any complaint while the guests are travelling so the Company can fix it, and in writing within 14 days after the trip.',
  '8. Duration. This agreement runs from {{start}} to {{end}}. Either party may end it with 30 days written notice. Confirmed bookings stay valid.',
  '9. Special terms. {{special}}',
  '10. Law. This agreement is governed by the laws of {{our.country}}.',
], ar: [
  'أُبرمت هذه الاتفاقية بتاريخ {{date}} بين {{our.name}}، {{our.address}} ("الشركة")، و{{party.name}}، {{party.address}}، {{party.country}} ("الوكيل").',
  '1. الغرض. تقدم الشركة خدمات الوجهات السياحية (الفنادق والتنقلات والجولات والمرشدين والخدمات المتعلقة بها) في وجهاتها، ويحجز الوكيل هذه الخدمات لعملائه.',
  '2. الأسعار. تمنح الشركة الوكيل أسعاراً صافية عبر بوابة الوكلاء وعروض الأسعار، ويحدد الوكيل سعر البيع لعملائه. الأسعار سرية ولا يجوز مشاركتها مع أي جهة أخرى.',
  '3. الحجوزات. لا يُعتبر الحجز مؤكداً إلا بعد إرسال الشركة تأكيداً كتابياً أو قسيمة. يلتزم الوكيل بتقديم أسماء النزلاء والتواريخ وأي طلبات خاصة كاملة وصحيحة.',
  '4. الدفع. يسدد الوكيل كل فاتورة بعملة {{currency}} خلال {{creditDays}} يوماً من تاريخ الفاتورة ما لم يذكر التأكيد خلاف ذلك. {{payment}}',
  '5. الإلغاء والتعديل. {{cancellation}} وتسري أيضاً شروط الإلغاء الخاصة بالفنادق والموردين المذكورة في التأكيد. يُحتسب عدم الحضور بالكامل.',
  '6. المسؤولية. تتحمل الشركة مسؤولية الخدمات التي تؤكدها، ولا تتحمل مسؤولية رحلات الطيران أو التأشيرات أو تأمين السفر أو الظروف الخارجة عن إرادتها مثل الطقس أو الإضرابات أو القرارات الحكومية.',
  '7. الشكاوى. يجب على الوكيل الإبلاغ عن أي شكوى أثناء الرحلة لتتمكن الشركة من معالجتها، وكتابياً خلال 14 يوماً بعد انتهاء الرحلة.',
  '8. المدة. تسري هذه الاتفاقية من {{start}} إلى {{end}}، ويجوز لأي طرف إنهاؤها بإشعار كتابي قبل 30 يوماً، وتبقى الحجوزات المؤكدة سارية.',
  '9. شروط خاصة. {{special}}',
  '10. القانون. تخضع هذه الاتفاقية لقوانين {{our.country}}.',
] };
T.Client = { title: { en: 'Travel Services Agreement', ar: 'اتفاقية خدمات سفر' }, en: [
  'This agreement is made on {{date}} between {{our.name}}, {{our.address}} ("the Company"), and {{party.name}}, {{party.country}} ("the Client").',
  '1. Services. The Company provides the travel services listed in the confirmed quotation and itinerary for the Client and the travellers named in it.',
  '2. Price and payment. The price is shown on the invoice in {{currency}}. {{payment}} Services are confirmed once payment is received as agreed.',
  '3. Cancellations and changes. {{cancellation}} Changes depend on availability and may cost extra.',
  '4. Travel documents. The Client is responsible for valid passports, visas, travel insurance and health requirements.',
  '5. Responsibility. The Company is not responsible for flights, or for events outside its control such as weather, strikes or government decisions.',
  '6. Special terms. {{special}}',
  '7. Law. This agreement is governed by the laws of {{our.country}}.',
], ar: [
  'أُبرمت هذه الاتفاقية بتاريخ {{date}} بين {{our.name}}، {{our.address}} ("الشركة")، و{{party.name}}، {{party.country}} ("العميل").',
  '1. الخدمات. تقدم الشركة خدمات السفر المذكورة في عرض السعر والبرنامج المؤكدين للعميل والمسافرين المذكورين فيه.',
  '2. السعر والدفع. يظهر السعر في الفاتورة بعملة {{currency}}. {{payment}} تُؤكد الخدمات بعد استلام الدفعة حسب الاتفاق.',
  '3. الإلغاء والتعديل. {{cancellation}} تخضع التعديلات للتوفر وقد تترتب عليها تكاليف إضافية.',
  '4. وثائق السفر. يتحمل العميل مسؤولية جوازات السفر والتأشيرات وتأمين السفر والمتطلبات الصحية.',
  '5. المسؤولية. لا تتحمل الشركة مسؤولية رحلات الطيران أو الظروف الخارجة عن إرادتها مثل الطقس أو الإضرابات أو القرارات الحكومية.',
  '6. شروط خاصة. {{special}}',
  '7. القانون. تخضع هذه الاتفاقية لقوانين {{our.country}}.',
] };
T.Hotel = { title: { en: 'Hotel Agreement', ar: 'اتفاقية فندق' }, en: [
  'This agreement is made on {{date}} between {{our.name}}, {{our.address}} ("the Company"), and {{party.name}}, {{party.address}}, {{party.country}} ("the Hotel").',
  '1. Rates. The Hotel gives the Company the contracted net rates attached to this agreement, valid from {{start}} to {{end}}. The Company may sell them to travel agents and clients at its own prices.',
  '2. Rate parity. The Hotel will not offer the same rooms to the Company\'s markets at lower public rates without offering them to the Company too.',
  '3. Reservations. The Hotel confirms each reservation in writing with a confirmation number within 24 hours of the request.',
  '4. Cancellation. {{cancellation}}',
  '5. Payment. The Company pays the Hotel\'s invoices within {{creditDays}} days of the guests\' departure. {{payment}}',
  '6. Commission. {{commission}}',
  '7. Guest service. The Hotel provides rooms and services as described, and tells the Company immediately about any problem with its guests.',
  '8. Chauffeur and guide rooms. Where agreed, the Hotel provides accommodation for chauffeurs and guides travelling with the Company\'s guests.',
  '9. Special terms. {{special}}',
  '10. Law. This agreement is governed by the laws of {{party.country}}.',
], ar: [
  'أُبرمت هذه الاتفاقية بتاريخ {{date}} بين {{our.name}}، {{our.address}} ("الشركة")، و{{party.name}}، {{party.address}}، {{party.country}} ("الفندق").',
  '1. الأسعار. يمنح الفندق الشركة الأسعار الصافية المتعاقد عليها والمرفقة بهذه الاتفاقية، والسارية من {{start}} إلى {{end}}، ويحق للشركة بيعها لوكلاء السفر والعملاء بأسعارها الخاصة.',
  '2. تكافؤ الأسعار. لا يعرض الفندق الغرف نفسها لأسواق الشركة بأسعار عامة أقل دون عرضها على الشركة أيضاً.',
  '3. الحجوزات. يؤكد الفندق كل حجز كتابياً مع رقم تأكيد خلال 24 ساعة من الطلب.',
  '4. الإلغاء. {{cancellation}}',
  '5. الدفع. تسدد الشركة فواتير الفندق خلال {{creditDays}} يوماً من مغادرة النزلاء. {{payment}}',
  '6. العمولة. {{commission}}',
  '7. خدمة النزلاء. يقدم الفندق الغرف والخدمات كما هو موضح، ويبلغ الشركة فوراً بأي مشكلة تتعلق بنزلائها.',
  '8. غرف السائقين والمرشدين. يوفر الفندق، حيثما اتُّفق، الإقامة للسائقين والمرشدين المرافقين لنزلاء الشركة.',
  '9. شروط خاصة. {{special}}',
  '10. القانون. تخضع هذه الاتفاقية لقوانين {{party.country}}.',
] };
T.Supplier = { title: { en: 'Supplier Agreement', ar: 'اتفاقية مورد' }, en: [
  'This agreement is made on {{date}} between {{our.name}}, {{our.address}} ("the Company"), and {{party.name}}, {{party.address}}, {{party.country}} ("the Supplier").',
  '1. Services. The Supplier provides the services and rates attached to this agreement (such as transport, tours, activities, guides or restaurants), valid from {{start}} to {{end}}.',
  '2. Quality and safety. The Supplier keeps all licences, insurance and safety standards required by law, and uses well-maintained vehicles and equipment.',
  '3. Confirmation. The Supplier confirms each service in writing and tells the Company immediately about any change or problem.',
  '4. Cancellation. {{cancellation}}',
  '5. Payment. The Company pays the Supplier\'s invoices within {{creditDays}} days after the service. {{payment}}',
  '6. Commission. {{commission}}',
  '7. Clients. The Supplier will not approach the Company\'s guests or agents directly to sell its services.',
  '8. Special terms. {{special}}',
  '9. Law. This agreement is governed by the laws of {{party.country}}.',
], ar: [
  'أُبرمت هذه الاتفاقية بتاريخ {{date}} بين {{our.name}}، {{our.address}} ("الشركة")، و{{party.name}}، {{party.address}}، {{party.country}} ("المورد").',
  '1. الخدمات. يقدم المورد الخدمات والأسعار المرفقة بهذه الاتفاقية (مثل النقل والجولات والأنشطة والمرشدين والمطاعم)، والسارية من {{start}} إلى {{end}}.',
  '2. الجودة والسلامة. يحتفظ المورد بجميع التراخيص والتأمين ومعايير السلامة التي يتطلبها القانون، ويستخدم مركبات ومعدات بحالة جيدة.',
  '3. التأكيد. يؤكد المورد كل خدمة كتابياً ويبلغ الشركة فوراً بأي تغيير أو مشكلة.',
  '4. الإلغاء. {{cancellation}}',
  '5. الدفع. تسدد الشركة فواتير المورد خلال {{creditDays}} يوماً بعد تقديم الخدمة. {{payment}}',
  '6. العمولة. {{commission}}',
  '7. العملاء. لا يتواصل المورد مباشرة مع نزلاء الشركة أو وكلائها لبيع خدماته.',
  '8. شروط خاصة. {{special}}',
  '9. القانون. تخضع هذه الاتفاقية لقوانين {{party.country}}.',
] };
T.Driver = { title: { en: 'Driver Service Agreement', ar: 'اتفاقية خدمات سائق' }, en: [
  'This agreement is made on {{date}} between {{our.name}}, {{our.address}} ("the Company"), and {{party.name}}, {{party.country}} ("the Chauffeur").',
  '1. Services. The Chauffeur drives the Company\'s guests on the tours and transfers the Company assigns, from {{start}} to {{end}}.',
  '2. Licence and vehicle. The Chauffeur holds a valid driving and tourist licence, and keeps the vehicle clean, safe, insured and air-conditioned.',
  '3. Rates. The Chauffeur is paid the agreed rates per km, day or transfer, as attached. {{payment}}',
  '4. Conduct. The Chauffeur is polite, on time, does not smoke or use alcohol while working, and follows the itinerary and the Company\'s log sheet.',
  '5. Shopping and commissions. The Chauffeur takes guests only to the shops and restaurants on the Company\'s list, and hands in stamped bills as requested.',
  '6. Accommodation. Where the hotel does not provide a chauffeur room, the Company arranges or pays for it as agreed.',
  '7. Special terms. {{special}}',
  '8. Law. This agreement is governed by the laws of {{our.country}}.',
], ar: [
  'أُبرمت هذه الاتفاقية بتاريخ {{date}} بين {{our.name}}، {{our.address}} ("الشركة")، و{{party.name}}، {{party.country}} ("السائق").',
  '1. الخدمات. يقود السائق نزلاء الشركة في الجولات والتنقلات التي تحددها الشركة، من {{start}} إلى {{end}}.',
  '2. الرخصة والمركبة. يحمل السائق رخصة قيادة ورخصة سياحية سارية، ويحافظ على المركبة نظيفة وآمنة ومؤمّنة ومكيفة.',
  '3. الأسعار. يُدفع للسائق السعر المتفق عليه لكل كيلومتر أو يوم أو تنقل، كما هو مرفق. {{payment}}',
  '4. السلوك. يلتزم السائق باللباقة والمواعيد، ولا يدخن ولا يتناول الكحول أثناء العمل، ويتبع البرنامج وكشف التشغيل الخاص بالشركة.',
  '5. التسوق والعمولات. لا يأخذ السائق النزلاء إلا إلى المتاجر والمطاعم المدرجة في قائمة الشركة، ويسلم الفواتير المختومة عند الطلب.',
  '6. الإقامة. إذا لم يوفر الفندق غرفة للسائق، ترتبها الشركة أو تدفع تكلفتها حسب الاتفاق.',
  '7. شروط خاصة. {{special}}',
  '8. القانون. تخضع هذه الاتفاقية لقوانين {{our.country}}.',
] };
T.Employee = { title: { en: 'Employment Contract', ar: 'عقد عمل' }, en: [
  'This contract is made on {{date}} between {{our.name}}, {{our.address}} ("the Employer"), and {{party.name}} ("the Employee").',
  '1. Position. The Employee is employed as {{position}}, working at {{workplace}}, starting on {{start}}.',
  '2. Salary. The monthly salary is {{salary}}, paid by the end of each month. {{payment}}',
  '3. Working hours. Normal working hours, rest days and public holidays follow the labour law of {{our.country}}.',
  '4. Leave. The Employee is entitled to annual leave and sick leave as set by the labour law of {{our.country}} and company policy.',
  '5. Probation. The first months of employment are a probation period as allowed by law.',
  '6. Confidentiality. The Employee keeps the Employer\'s rates, clients, agents and suppliers confidential, during and after employment, and does not work with them privately.',
  '7. Ending the contract. Either party may end this contract with the notice required by the labour law of {{our.country}}. {{end}}',
  '8. Special terms. {{special}}',
  '9. Law. This contract is governed by the labour law of {{our.country}}. Where the law gives the Employee more rights than this contract, the law applies.',
], ar: [
  'أُبرم هذا العقد بتاريخ {{date}} بين {{our.name}}، {{our.address}} ("صاحب العمل")، و{{party.name}} ("الموظف").',
  '1. الوظيفة. يُعيَّن الموظف بوظيفة {{position}} في {{workplace}} اعتباراً من {{start}}.',
  '2. الراتب. الراتب الشهري {{salary}}، ويُدفع في نهاية كل شهر. {{payment}}',
  '3. ساعات العمل. تخضع ساعات العمل وأيام الراحة والعطل الرسمية لقانون العمل في {{our.country}}.',
  '4. الإجازات. يستحق الموظف الإجازة السنوية والمرضية وفق قانون العمل في {{our.country}} وسياسة الشركة.',
  '5. فترة التجربة. تكون الأشهر الأولى من العمل فترة تجربة وفق ما يسمح به القانون.',
  '6. السرية. يحافظ الموظف على سرية أسعار صاحب العمل وعملائه ووكلائه ومورديه أثناء العمل وبعده، ولا يتعامل معهم بشكل خاص.',
  '7. إنهاء العقد. يجوز لأي طرف إنهاء هذا العقد بالإشعار الذي يتطلبه قانون العمل في {{our.country}}. {{end}}',
  '8. شروط خاصة. {{special}}',
  '9. القانون. يخضع هذا العقد لقانون العمل في {{our.country}}، وإذا منح القانون الموظف حقوقاً أكثر من هذا العقد يُطبق القانون.',
] };
export const DEFAULT_TPL = T;
