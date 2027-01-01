import React from 'react'
import Navbar from './Navbar'
import Footer from './Footer'
import Preloader from './Preloader'
import ScrollProgress from './ScrollProgress'
import ScrollToTopButton from './ScrollToTopButton'
import Toast from './Toast'

export default function CompanyChrome({header}) {
  return header
    ? <><Preloader /><ScrollProgress /><Navbar /></>
    : <><Footer /><ScrollToTopButton /><Toast /></>
}
