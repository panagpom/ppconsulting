export function newsletterMessages(locale:string){return locale==='el'?{
 invalid:'Συμπληρώστε έγκυρο email και επιλέξτε Ιδιώτης ή Επιχείρηση.',error:'Δεν ολοκληρώθηκε το αίτημα. Δοκιμάστε ξανά ή επικοινωνήστε μαζί μας.',sending:'Αποστολή…',open:'Εγγραφή στο newsletter',contact:'Επικοινωνήστε μαζί μας για το newsletter',preferences:'Προτιμήσεις απορρήτου',close:'Κλείσιμο',prompts:'Να εμφανίζονται αυτόματες προσκλήσεις εγγραφής',explanation:'Η επιλογή ισχύει σε αυτό το πρόγραμμα περιήγησης. Δεν σας διαγράφει από τα email· χρησιμοποιήστε τον σύνδεσμο διαγραφής σε κάθε email.',reset:'Επαναφορά προτιμήσεων',saved:'Οι προτιμήσεις ενημερώθηκαν.',resetDone:'Έγινε επαναφορά των προτιμήσεων.',sessionOnly:'Η αποθήκευση δεν είναι διαθέσιμη. Η επιλογή ισχύει μόνο σε αυτή τη σελίδα.',footerLabel:'Newsletter'
}:{invalid:'Enter a valid email and select Individual or Business.',error:'Your request could not be completed. Try again or contact us.',sending:'Sending…',open:'Join the newsletter',contact:'Contact us about the newsletter',preferences:'Privacy preferences',close:'Close',prompts:'Allow automatic newsletter invitations',explanation:'This choice applies to this browser. It does not unsubscribe you from emails; use the unsubscribe link in each email.',reset:'Reset preferences',saved:'Preferences updated.',resetDone:'Preferences reset.',sessionOnly:'Storage is unavailable. This choice applies only to this page.',footerLabel:'Newsletter'};}
export function newsletterPreferenceMessages(locale:string) {
 return locale==='el'?{
  title:'Προτιμήσεις cookies',
  summary:'Επιλέξτε αν θέλετε να επιτρέψετε τα προαιρετικά cookies και τη σχετική αποθήκευση στον browser σας.',
  necessary:'Τα απαραίτητα δεδομένα θυμούνται την επιλογή σας για τα cookies.',
  optional:'Οι προαιρετικές ρυθμίσεις θυμούνται πότε εμφανίστηκε η πρόσκληση και ελέγχουν αν είστε ήδη συνδρομητής.',
  allow:'Αποδοχή όλων', deny:'Μόνο απαραίτητα', privacy:'Πολιτική Απορρήτου',
  active:'Τρέχουσα επιλογή: προαιρετικά ενεργά.', inactive:'Τρέχουσα επιλογή: μόνο απαραίτητα.', pending:'Επιλέξτε αν επιτρέπετε τις προαιρετικές ρυθμίσεις.',
 }:{
  title:'Cookie preferences',
  summary:'Choose whether to allow optional cookies and related storage in your browser.',
  necessary:'Essential storage remembers your cookie choice.',
  optional:'Optional settings remember when the invitation appeared and check whether you already subscribe.',
  allow:'Accept all', deny:'Essential only', privacy:'Privacy Policy',
  active:'Current choice: optional settings enabled.', inactive:'Current choice: essential only.', pending:'Choose whether to allow optional settings.',
 };
}
