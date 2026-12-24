import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata:Metadata={title:'Bank & Bend | Fishing Finder',description:'Find Washington and Oregon bank-fishing access, compare personal-fit scores, and check dated conditions.',icons:{icon:[{url:'/favicon.svg',type:'image/svg+xml'},{url:'/favicon.ico',sizes:'32x32'},{url:'/icon-512.png',sizes:'512x512',type:'image/png'}],apple:[{url:'/apple-touch-icon.png',sizes:'180x180',type:'image/png'}]}};
export const viewport:Viewport={themeColor:'#121e19',colorScheme:'dark'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
