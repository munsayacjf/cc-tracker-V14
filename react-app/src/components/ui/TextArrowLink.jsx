import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
export default function TextArrowLink({to,onClick,label,children,as='link'}){
 const content=<>{children||label}<ArrowRight aria-hidden="true" size={16}/></>;
 return as==='button'?<button type="button" className="text-arrow-link" onClick={onClick}>{content}</button>:<Link className="text-arrow-link" to={to}>{content}</Link>;
}
