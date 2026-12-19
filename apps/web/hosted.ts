// The hosted demo is the same app built with VITE_HOSTED=1 and served as static files
// (AWS Amplify Hosting). It has no server, so the signed-out example and the temporary
// check work fully in the browser, while accounts, private trips and AI assistance stay
// in the local version.
export const HOSTED = import.meta.env?.VITE_HOSTED === '1'
export const LOCAL_GUIDE = 'https://github.com/biney25/cutoff#run-it-locally'
export const HOSTED_MESSAGE =
  'This hosted demo has no server. Accounts, private trips and AI assistance run in the local version.'
