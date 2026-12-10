import React from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../../../Context/AuthContext'
import { adminLandingPath } from '../../../utils/adminLanding'

// /admin index: send each admin-area user to their own landing page.
const AdminIndexRedirect = () => {
    const { user } = useAuth()
    return <Navigate to={adminLandingPath(user).replace('/admin/', '')} replace />
}

export default AdminIndexRedirect
